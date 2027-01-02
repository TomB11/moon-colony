package com.mooncolony.rules;

import static com.mooncolony.rules.Balance.CITY_HALL;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.ToDoubleFunction;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import com.mooncolony.rules.Balance.BuildingType;
import com.mooncolony.rules.Balance.Expansion;
import com.mooncolony.rules.Colony.PlacedBuilding;
import com.mooncolony.rules.ColonyStats.ArrivalsStatus;
import com.mooncolony.rules.ColonyStats.ExpansionStatus;
import com.mooncolony.rules.ColonyStats.Homes;
import com.mooncolony.rules.ColonyStats.Supply;
import com.mooncolony.rules.Missions.MissionStatus;
import com.mooncolony.rules.Previews.Condition;
import com.mooncolony.rules.Previews.ConditionKind;
import com.mooncolony.rules.Previews.NeighbourChange;
import com.mooncolony.rules.Previews.PlotPreview;
import com.mooncolony.rules.Previews.UpgradePreview;
import com.mooncolony.rules.RuleViolation.Code;
import com.mooncolony.rules.Town.HomeMood;
import com.mooncolony.rules.Town.Stars;

/** The rules of the game. Each action takes a colony and returns the changed one. */
public class ColonyRules {

    private final Balance balance;
    private final ReleaseLimits limits;
    private final Missions missions;
    private final Map<String, BuildingType> types;

    public ColonyRules(Balance balance, ReleaseLimits limits) {
        this.balance = balance;
        this.limits = limits;
        this.missions = new Missions(balance, this::stats);
        this.types = balance.buildings().stream().collect(Collectors.toMap(BuildingType::id, t -> t));
    }

    /** Buildings that the player can choose from in this version, City Hall included. */
    public List<BuildingType> availableBuildings() {
        return balance.buildings().stream().filter(limits::offers).toList();
    }

    public Colony newColony(UUID id) {
        var start = balance.start();
        return new Colony(id, 0, start.money(), start.colonists(), start.grid(), 0, 0, 0,
                false, List.of(new PlacedBuilding(CITY_HALL, 0, 0)));
    }

    /**
     * Order matters: income and upkeep, shortage check, penalty, colonists, missions, then the emergency delivery. A day
     * without money for the upkeep is as bad for morale as a shortage; both at once count as one.
     */
    public Colony advanceDay(Colony colony) {
        var before = stats(colony);
        var shortage = balance.shortage();

        boolean bad = before.shortage() || before.unpaid();
        double penalty = bad
                ? Math.max(shortage.moraleFloor(), colony.shortagePenalty() + shortage.moralePerDay())
                : Math.min(0, colony.shortagePenalty() + shortage.recoveryPerDay());
        int calmDays = bad ? 0 : colony.daysWithoutShortage() + 1;

        var changed = colony.nextDay(Math.max(0, colony.money() + before.net()), penalty, calmDays);
        int arrivals = stats(changed).arrivalsPerDay();
        var next = missions.settle(missions.judgeDay(changed.withColonists(changed.colonists() + arrivals)));
        var emergency = balance.emergency();
        boolean stuck = before.net() <= 0 && next.money() < emergency.moneyBelow();
        return stuck && !next.emergencyUsed() ? next.withEmergency(emergency.amount()) : next;
    }

    public Colony build(Colony colony, String typeId, int row, int col) {
        var type = type(typeId).orElseThrow(() -> new RuleViolation(Code.UNKNOWN_BUILDING));
        if (typeId.equals(CITY_HALL)) {
            throw new RuleViolation(Code.CITY_HALL_FIXED);
        }
        if (type.unlock() > colony.grid() || !limits.offers(type)) {
            throw new RuleViolation(Code.BUILDING_LOCKED);
        }
        if (type.requiresBuilding() != null && !has(colony, type.requiresBuilding())) {
            throw new RuleViolation(Code.REQUIRES_BUILDING);
        }
        var refusal = survey(colony).preview(type, row, col).refusal();
        if (refusal != null) {
            throw new RuleViolation(refusal);
        }
        if (type.cost() > colony.money()) {
            throw new RuleViolation(Code.NOT_ENOUGH_MONEY);
        }
        return missions.settle(
                with(colony, colony.money() - type.cost(), colony.grid(), withNew(colony, typeId, row, col)));
    }

    /** The current mission, or null when all are done. */
    public MissionStatus mission(Colony colony) {
        return missions.status(colony);
    }

    /** What the building would do on each plot under the dome. Says nothing about money. */
    public List<PlotPreview> previewPlots(Colony colony, String typeId) {
        var type = type(typeId).orElseThrow(() -> new RuleViolation(Code.UNKNOWN_BUILDING));
        int reach = colony.grid() / 2;
        var survey = survey(colony);
        return IntStream.rangeClosed(-reach, reach).boxed()
                .flatMap(row -> IntStream.rangeClosed(-reach, reach)
                        .mapToObj(col -> survey.preview(type, row, col)))
                .toList();
    }

    /** One colony as it is now, to ask about many of its buildings without working everything out each time. */
    public class Survey {

        private final Colony colony;
        private final Town town;
        private final Effect totals;

        private Survey(Colony colony) {
            this.colony = colony;
            this.town = town(colony);
            this.totals = totals(colony, town);
        }

        /** Null when the building is not a home. */
        public HomeMood mood(PlacedBuilding placed) {
            return town.mood(placed);
        }

        /** Null when the building has no stars. */
        public Stars stars(PlacedBuilding placed) {
            return town.stars(placed);
        }

        /** What a standing building does for the colony: the difference to a colony without it. */
        public Effect contribution(PlacedBuilding placed) {
            var without = colony.withBuildings(colony.buildings().stream().filter(b -> !b.equals(placed)).toList());
            return totals.minus(totals(without, town(without)));
        }

        /** Null when the building is at its top level. */
        public UpgradePreview previewUpgrade(PlacedBuilding placed) {
            if (placed.level() >= balance.upgrades().maxLevel()) {
                return null;
            }
            double cost = type(placed.type()).orElseThrow().upgradeCosts().get(placed.level() - 1);
            var upgraded = colony.withBuildings(withUpgraded(colony, placed));
            var after = town(upgraded);
            return new UpgradePreview(cost, conditions(colony, town, placed), totals(upgraded, after).minus(totals),
                    after.mood(buildingAt(upgraded, placed.row(), placed.col()).orElseThrow()),
                    changes(colony, town, upgraded, after));
        }

        private PlotPreview preview(BuildingType type, int row, int col) {
            int reach = colony.grid() / 2;
            if (row < -reach || row > reach || col < -reach || col > reach) {
                return PlotPreview.refused(row, col, Code.OUTSIDE_DOME, null);
            }
            if (buildingAt(colony, row, col).isPresent()) {
                return PlotPreview.refused(row, col, Code.PLOT_TAKEN, null);
            }
            var inTheWay = town.around(row, col).map(b -> type(b.type()).orElseThrow())
                    .filter(n -> balance.placementBans().stream().anyMatch(ban -> ban.separates(type, n)))
                    .findFirst();
            if (inTheWay.isPresent()) {
                return PlotPreview.refused(row, col, Code.TOO_CLOSE, inTheWay.get().id());
            }
            var built = colony.withBuildings(withNew(colony, type.id(), row, col));
            var after = town(built);
            var placed = buildingAt(built, row, col).orElseThrow();
            return new PlotPreview(row, col, null, null, totals(built, after).minus(totals), after.mood(placed),
                    after.stars(placed), changes(colony, town, built, after));
        }
    }

    public Survey survey(Colony colony) {
        return new Survey(colony);
    }

    /** Null when the building is not a home. */
    public HomeMood mood(Colony colony, PlacedBuilding placed) {
        return town(colony).mood(placed);
    }

    /** Null when the building has no stars. */
    public Stars stars(Colony colony, PlacedBuilding placed) {
        return town(colony).stars(placed);
    }

    /** Buildings that stand unchanged in both colonies but feel the difference. */
    private List<NeighbourChange> changes(Colony before, Town townBefore, Colony after, Town townAfter) {
        return before.buildings().stream().filter(new HashSet<>(after.buildings())::contains).flatMap(b -> {
            var mood = townBefore.mood(b);
            var stars = townBefore.stars(b);
            var change = new NeighbourChange(b.type(), b.row(), b.col(),
                    mood == null ? null : (Double) mood.morale(),
                    mood == null ? null : (Double) townAfter.mood(b).morale(),
                    stars == null ? null : (Integer) stars.count(),
                    stars == null ? null : (Integer) townAfter.stars(b).count());
            return Objects.equals(change.moraleFrom(), change.moraleTo())
                    && Objects.equals(change.starsFrom(), change.starsTo()) ? Stream.empty() : Stream.of(change);
        }).toList();
    }

    /** What a standing building does for the colony: the difference to a colony without it. */
    public Effect contribution(Colony colony, PlacedBuilding placed) {
        return survey(colony).contribution(placed);
    }

    /** Null when the building is at its top level. */
    public UpgradePreview previewUpgrade(Colony colony, PlacedBuilding placed) {
        return survey(colony).previewUpgrade(placed);
    }

    private List<Condition> conditions(Colony colony, Town town, PlacedBuilding placed) {
        var type = type(placed.type()).orElseThrow();
        int level = placed.level() + 1;
        var stars = town.stars(placed);
        var rule = balance.upgradeConditions().of(type, stars != null, level);
        var all = new ArrayList<Condition>();
        if (!placed.type().equals(CITY_HALL)) {
            int hall = colony.buildings().stream().filter(b -> b.type().equals(CITY_HALL))
                    .mapToInt(PlacedBuilding::level).findFirst().orElseThrow();
            all.add(atLeast(ConditionKind.CITY_HALL_LEVEL, level, hall));
        }
        if (rule.grid() != null) {
            all.add(new Condition(ConditionKind.GRID, rule.grid(), colony.grid(), List.of(),
                    colony.grid() >= rule.grid(), rule.grid() > limits.maxGrid()));
        }
        if (rule.colonists() != null) {
            all.add(atLeast(ConditionKind.COLONISTS, rule.colonists(), colony.colonists()));
        }
        if (rule.morale() != null) {
            all.add(atLeast(ConditionKind.MORALE, rule.morale(), town.morale()));
        }
        if (rule.homeMorale() != null) {
            all.add(atLeast(ConditionKind.HOME_MORALE, rule.homeMorale(), town.mood(placed).morale()));
        }
        if (rule.stars() != null) {
            all.add(atLeast(ConditionKind.STARS, rule.stars(), stars.count()));
        }
        if (rule.hasBuilding() != null) {
            boolean later = availableBuildings().stream().noneMatch(b -> b.id().equals(rule.hasBuilding()));
            all.add(new Condition(ConditionKind.HAS_BUILDING, 0, 0, List.of(rule.hasBuilding()),
                    has(colony, rule.hasBuilding()), later));
        }
        return all;
    }

    private static Condition atLeast(ConditionKind kind, double need, double have) {
        return new Condition(kind, need, have, List.of(), have >= need, false);
    }

    /** Raises a building one level on its own plot. City Hall can be upgraded too. */
    public Colony upgrade(Colony colony, int row, int col) {
        var placed = buildingAt(colony, row, col).orElseThrow(() -> new RuleViolation(Code.PLOT_EMPTY));
        var next = previewUpgrade(colony, placed);
        if (next == null) {
            throw new RuleViolation(Code.TOP_LEVEL);
        }
        if (!next.conditions().stream().allMatch(Condition::met)) {
            throw new RuleViolation(Code.UPGRADE_CONDITIONS);
        }
        if (next.cost() > colony.money()) {
            throw new RuleViolation(Code.NOT_ENOUGH_MONEY);
        }
        return missions.settle(
                with(colony, colony.money() - next.cost(), colony.grid(), withUpgraded(colony, placed)));
    }

    /** Returns a share of everything spent on the building, upgrades included. */
    public Colony demolish(Colony colony, int row, int col) {
        var placed = buildingAt(colony, row, col).orElseThrow(() -> new RuleViolation(Code.PLOT_EMPTY));
        if (placed.type().equals(CITY_HALL)) {
            throw new RuleViolation(Code.CITY_HALL_FIXED);
        }
        var type = type(placed.type()).orElseThrow();
        double spent = type.cost()
                + type.upgradeCosts().stream().limit(placed.level() - 1).mapToDouble(Double::doubleValue).sum();
        var buildings = colony.buildings().stream().filter(b -> !b.isAt(row, col)).toList();
        return missions.settle(
                with(colony, colony.money() + spent * balance.demolishRefund(), colony.grid(), buildings));
    }

    public Colony expand(Colony colony) {
        var next = stats(colony).expansion();
        if (next == null || !next.ready()) {
            throw new RuleViolation(Code.EXPANSION_NOT_READY);
        }
        return missions.settle(with(colony, colony.money() - next.cost(), next.to(), colony.buildings()));
    }

    public ColonyStats stats(Colony colony) {
        var town = town(colony);
        var electricity = supply(colony, BuildingType::electricity, town.dustOnSolar(), 0);
        var water = supply(colony, BuildingType::water, 0, colony.colonists() * balance.waterPerColonist());
        boolean shortage = electricity.balance() < 0 || water.balance() < 0;

        double morale = town.morale();
        double income = town.income() * (shortage ? balance.shortage().incomeFactor() : 1);
        double upkeep = sum(colony, BuildingType::upkeep);
        double net = income - upkeep;
        int housing = (int) sum(colony, BuildingType::housing);

        int arrivals = arrivals(colony.colonists(), housing, morale, shortage);
        return new ColonyStats(electricity, water, morale, homes(colony, town), income, upkeep,
                net < 0 ? (Integer) (int) Math.floor(colony.money() / -net) : null, colony.money() + net < 0, housing,
                shortage, arrivals, arrivalsStatus(arrivals, morale, shortage), expansionStatus(colony, morale));
    }

    /** How many colonists come in a day; negative when they leave. */
    private int arrivals(int colonists, int housing, double morale, boolean shortage) {
        var low = balance.lowMorale();
        if (morale < low.leaveBelow()) {
            int left = Math.max(low.minColonists(),
                    colonists - (int) Math.ceil(colonists * low.leaveSharePerDay()));
            return Math.min(0, left - colonists);
        }
        var rule = balance.arrivals();
        if (morale < rule.minMorale() || shortage) {
            return 0;
        }
        int wanted = rule.basePerDay() + colonists / rule.extraPerColonists()
                + (morale >= rule.highMorale() ? rule.highMoraleBonus() : 0);
        return Math.clamp(housing - colonists, 0, wanted);
    }

    private ArrivalsStatus arrivalsStatus(int arrivals, double morale, boolean shortage) {
        if (arrivals > 0) {
            return ArrivalsStatus.ARRIVING;
        }
        if (arrivals < 0) {
            return ArrivalsStatus.LEAVING;
        }
        if (shortage) {
            return ArrivalsStatus.SHORTAGE;
        }
        return morale < balance.arrivals().minMorale() ? ArrivalsStatus.LOW_MORALE : ArrivalsStatus.NO_HOUSING;
    }

    private ExpansionStatus expansionStatus(Colony colony, double morale) {
        return balance.expansionFrom(colony.grid())
                .filter(e -> e.to() <= limits.maxGrid())
                .map((Expansion e) -> new ExpansionStatus(e.to(), e.colonists(), e.morale(), e.cost(),
                        balance.basicNeedsDays(),
                        colony.colonists() >= e.colonists(),
                        morale >= e.morale(),
                        colony.daysWithoutShortage() >= balance.basicNeedsDays(),
                        colony.money() >= e.cost()))
                .orElse(null);
    }

    private Homes homes(Colony colony, Town town) {
        var moods = colony.buildings().stream().map(town::mood).filter(Objects::nonNull).toList();
        var missing = new TreeMap<String, Integer>();
        moods.forEach(m -> m.missing().forEach(want -> missing.merge(want, 1, Integer::sum)));
        return new Homes(moods.size(), (int) moods.stream().filter(m -> m.missing().isEmpty()).count(), missing);
    }

    /** The figures that a change is measured by, before any shortage. */
    private Effect totals(Colony colony, Town town) {
        return new Effect(town.income(), 0 - sum(colony, BuildingType::upkeep), sum(colony, BuildingType::housing),
                sum(colony, BuildingType::electricity) + town.dustOnSolar(), sum(colony, BuildingType::water),
                town.morale(), town.industryTogether(), town.dustOnSolar());
    }

    private Supply supply(Colony colony, ToDoubleFunction<BuildingType> amount, double lost, double alsoUsed) {
        return new Supply(
                sum(colony, t -> Math.max(0, amount.applyAsDouble(t))) + lost,
                sum(colony, t -> Math.max(0, -amount.applyAsDouble(t))) + alsoUsed);
    }

    private double sum(Colony colony, ToDoubleFunction<BuildingType> amount) {
        return colony.buildings().stream()
                .mapToDouble(b -> amount.applyAsDouble(type(b.type()).orElseThrow()) * multiplier(b))
                .sum();
    }

    private double multiplier(PlacedBuilding b) {
        return balance.upgrades().multiplier().get(b.level() - 1);
    }

    private Town town(Colony colony) {
        return new Town(balance, colony);
    }

    private static boolean has(Colony colony, String typeId) {
        return colony.buildings().stream().anyMatch(b -> b.type().equals(typeId));
    }

    private static List<PlacedBuilding> withNew(Colony colony, String typeId, int row, int col) {
        return Stream.concat(colony.buildings().stream(), Stream.of(new PlacedBuilding(typeId, row, col))).toList();
    }

    private static List<PlacedBuilding> withUpgraded(Colony colony, PlacedBuilding placed) {
        var upgraded = new PlacedBuilding(placed.type(), placed.row(), placed.col(), placed.level() + 1);
        return colony.buildings().stream().map(b -> b.equals(placed) ? upgraded : b).toList();
    }

    private Optional<BuildingType> type(String id) {
        return Optional.ofNullable(types.get(id));
    }

    private static Optional<PlacedBuilding> buildingAt(Colony colony, int row, int col) {
        return colony.buildings().stream().filter(b -> b.isAt(row, col)).findFirst();
    }

    private static Colony with(Colony c, double money, int grid, List<PlacedBuilding> buildings) {
        return c.with(money, grid, buildings);
    }
}
