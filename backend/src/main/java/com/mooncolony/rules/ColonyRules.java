package com.mooncolony.rules;

import static com.mooncolony.rules.Balance.CITY_HALL;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.ToDoubleFunction;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import com.mooncolony.rules.Balance.BuildingType;
import com.mooncolony.rules.Balance.Expansion;
import com.mooncolony.rules.Colony.PlacedBuilding;
import com.mooncolony.rules.ColonyStats.ArrivalsStatus;
import com.mooncolony.rules.ColonyStats.ExpansionStatus;
import com.mooncolony.rules.ColonyStats.MoraleParts;
import com.mooncolony.rules.ColonyStats.Need;
import com.mooncolony.rules.ColonyStats.Supply;
import com.mooncolony.rules.Previews.Condition;
import com.mooncolony.rules.Previews.ConditionKind;
import com.mooncolony.rules.Previews.PlotPreview;
import com.mooncolony.rules.Previews.UpgradePreview;
import com.mooncolony.rules.RuleViolation.Code;

/** The rules of the game. Each action takes a colony and returns the changed one. */
public class ColonyRules {

    private static final String SOLAR_PLANT = "solar_plant";

    private final Balance balance;
    private final ReleaseLimits limits;

    public ColonyRules(Balance balance, ReleaseLimits limits) {
        this.balance = balance;
        this.limits = limits;
    }

    /** Buildings that the player can choose from in this version, City Hall included. */
    public List<BuildingType> availableBuildings() {
        return balance.buildings().stream().filter(b -> b.unlock() <= limits.maxBuildingUnlock()).toList();
    }

    public Colony newColony(UUID id) {
        var start = balance.start();
        return new Colony(id, 0, start.money(), start.colonists(), start.grid(), 0, 0,
                List.of(new PlacedBuilding(CITY_HALL, 0, 0)));
    }

    /** Order matters: income, shortage check, shortage penalty, then colonists. */
    public Colony advanceDay(Colony colony) {
        var before = stats(colony);
        var shortage = balance.shortage();

        double penalty = before.shortage()
                ? Math.max(shortage.moraleFloor(), colony.shortagePenalty() + shortage.moralePerDay())
                : Math.min(0, colony.shortagePenalty() + shortage.recoveryPerDay());
        int calmDays = before.shortage() ? 0 : colony.daysWithoutShortage() + 1;

        var changed = new Colony(colony.id(), colony.day() + 1, colony.money() + before.income(), colony.colonists(),
                colony.grid(), penalty, calmDays, colony.buildings());
        int arrivals = stats(changed).arrivalsPerDay();
        return new Colony(changed.id(), changed.day(), changed.money(), changed.colonists() + arrivals,
                changed.grid(), changed.shortagePenalty(), changed.daysWithoutShortage(), changed.buildings());
    }

    public Colony build(Colony colony, String typeId, int row, int col) {
        var type = type(typeId).orElseThrow(() -> new RuleViolation(Code.UNKNOWN_BUILDING));
        if (typeId.equals(CITY_HALL)) {
            throw new RuleViolation(Code.CITY_HALL_FIXED);
        }
        if (type.unlock() > Math.min(colony.grid(), limits.maxBuildingUnlock())) {
            throw new RuleViolation(Code.BUILDING_LOCKED);
        }
        if (type.requiresBuilding() != null && !has(colony, type.requiresBuilding())) {
            throw new RuleViolation(Code.REQUIRES_BUILDING);
        }
        var refusal = preview(colony, type, row, col).refusal();
        if (refusal != null) {
            throw new RuleViolation(refusal);
        }
        if (type.cost() > colony.money()) {
            throw new RuleViolation(Code.NOT_ENOUGH_MONEY);
        }
        return with(colony, colony.money() - type.cost(), colony.grid(), withNew(colony, typeId, row, col));
    }

    /** What the building would do on each plot under the dome. Says nothing about money. */
    public List<PlotPreview> previewPlots(Colony colony, String typeId) {
        var type = type(typeId).orElseThrow(() -> new RuleViolation(Code.UNKNOWN_BUILDING));
        int reach = colony.grid() / 2;
        return IntStream.rangeClosed(-reach, reach).boxed()
                .flatMap(row -> IntStream.rangeClosed(-reach, reach)
                        .mapToObj(col -> preview(colony, type, row, col)))
                .toList();
    }

    private PlotPreview preview(Colony colony, BuildingType type, int row, int col) {
        int reach = colony.grid() / 2;
        if (row < -reach || row > reach || col < -reach || col > reach) {
            return new PlotPreview(row, col, Code.OUTSIDE_DOME, null, null);
        }
        if (buildingAt(colony, row, col).isPresent()) {
            return new PlotPreview(row, col, Code.PLOT_TAKEN, null, null);
        }
        var inTheWay = neighbours(colony, row, col)
                .filter(n -> balance.placementBans().stream().anyMatch(ban -> ban.separates(type, n)))
                .findFirst();
        if (inTheWay.isPresent()) {
            return new PlotPreview(row, col, Code.TOO_CLOSE, inTheWay.get().id(), null);
        }
        var built = with(colony, colony.money(), colony.grid(), withNew(colony, type.id(), row, col));
        return new PlotPreview(row, col, null, null, totals(built).minus(totals(colony)));
    }

    /** What a standing building does for the colony: the difference to a colony without it. */
    public Effect contribution(Colony colony, PlacedBuilding placed) {
        var without = colony.buildings().stream().filter(b -> !b.equals(placed)).toList();
        return totals(colony).minus(totals(with(colony, colony.money(), colony.grid(), without)));
    }

    /** Null when the building is at its top level. */
    public UpgradePreview previewUpgrade(Colony colony, PlacedBuilding placed) {
        if (placed.level() >= balance.upgrades().maxLevel()) {
            return null;
        }
        double cost = type(placed.type()).orElseThrow().upgradeCosts().get(placed.level() - 1);
        var upgraded = with(colony, colony.money(), colony.grid(), withUpgraded(colony, placed));
        return new UpgradePreview(cost, conditions(colony, placed), totals(upgraded).minus(totals(colony)));
    }

    private List<Condition> conditions(Colony colony, PlacedBuilding placed) {
        var type = type(placed.type()).orElseThrow();
        int level = placed.level() + 1;
        var rule = balance.upgradeConditions().of(type, level);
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
            all.add(atLeast(ConditionKind.MORALE, rule.morale(), stats(colony).morale()));
        }
        var around = neighbours(colony, placed.row(), placed.col()).map(BuildingType::category).toList();
        if (rule.besideAny() != null) {
            all.add(beside(rule.besideAny(), around));
        }
        if (rule.besideAll() != null) {
            rule.besideAll().forEach(category -> all.add(beside(List.of(category), around)));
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

    private static Condition beside(List<String> categories, List<String> around) {
        return new Condition(ConditionKind.BESIDE, 0, 0, categories, categories.stream().anyMatch(around::contains),
                false);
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
        return with(colony, colony.money() - next.cost(), colony.grid(), withUpgraded(colony, placed));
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
        return with(colony, colony.money() + spent * balance.demolishRefund(), colony.grid(), buildings);
    }

    public Colony expand(Colony colony) {
        var next = stats(colony).expansion();
        if (next == null || !next.ready()) {
            throw new RuleViolation(Code.EXPANSION_NOT_READY);
        }
        return with(colony, colony.money() - next.cost(), next.to(), colony.buildings());
    }

    public ColonyStats stats(Colony colony) {
        var around = surroundings(colony);
        var electricity = supply(colony, BuildingType::electricity, around.dustOnSolar(), 0);
        var water = supply(colony, BuildingType::water, 0, colony.colonists() * balance.waterPerColonist());
        boolean shortage = electricity.balance() < 0 || water.balance() < 0;

        var needs = needs(colony);
        var parts = moraleParts(colony, around, needs);
        double morale = Math.clamp(parts.sum(), 0, 100);
        double earth = balance.earthSupport().perDay()
                + balance.earthSupport().perColonistPerDay() * colony.colonists();
        double mining = around.income() * (shortage ? balance.shortage().miningIncomeFactor() : 1);
        int housing = (int) sum(colony, BuildingType::housing);

        int arrivals = arrivals(colony.colonists(), housing, morale, shortage);
        return new ColonyStats(electricity, water, morale, parts, needs, earth, mining, housing, shortage, arrivals,
                arrivalsStatus(arrivals, morale, shortage), expansionStatus(colony, morale));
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

    /** Income from mines and everything that depends on which buildings are neighbours. */
    private record Surroundings(double income, double industryTogether, double homesNearTown,
                                double homesNearIndustry, double dustOnSolar) {}

    private Surroundings surroundings(Colony colony) {
        var rule = balance.neighbours();
        double plain = 0;
        double withBonus = 0;
        double nearTown = 0;
        double nearIndustry = 0;
        double dust = 0;
        for (var b : colony.buildings()) {
            var type = type(b.type()).orElseThrow();
            var around = neighbours(colony, b.row(), b.col()).map(BuildingType::category).toList();
            long industry = around.stream().filter("industry"::equals).count();
            if (type.income() != 0) {
                double income = type.income() * multiplier(b);
                plain += income;
                withBonus += income * (1 + Math.min(rule.industryIncomeBonusMax(),
                        rule.industryIncomeBonusPerIndustryNeighbour() * industry));
            }
            if (type.category().equals("housing")) {
                nearTown += around.contains("services") || around.contains("leisure")
                        ? rule.homeBesideServiceOrLeisureMorale() : 0;
                nearIndustry += industry > 0 ? rule.homeBesideIndustryMorale() : 0;
            }
            if (type.id().equals(SOLAR_PLANT) && industry > 0) {
                dust -= rule.solarElectricityLossBesideIndustryPerLevel() * b.level();
            }
        }
        // The small addition keeps sums such as 21.999999 from losing a whole coin.
        double income = Math.floor(withBonus + 1e-9);
        return new Surroundings(income, income - plain, nearTown, nearIndustry, dust);
    }

    /** Needs that no building of this version can serve are left out. */
    private List<Need> needs(Colony colony) {
        int colonists = colony.colonists();
        return balance.needs().startsAt().entrySet().stream()
                .filter(e -> availableBuildings().stream().anyMatch(b -> serves(b, e.getKey())))
                .map(e -> {
                    int served = (int) sum(colony, b -> serves(b, e.getKey()) ? b.serves().colonists() : 0);
                    int loss = colonists < e.getValue() ? 0 : (int) Math.ceil(
                            (double) balance.needs().maxMoraleLoss() * Math.max(0, colonists - served) / colonists);
                    return new Need(e.getKey(), e.getValue(), served, loss);
                })
                .toList();
    }

    private static boolean serves(BuildingType type, String need) {
        return type.serves() != null && type.serves().need().equals(need);
    }

    private MoraleParts moraleParts(Colony colony, Surroundings around, List<Need> needs) {
        var expect = balance.expectations();
        int crowd = Math.max(0, colony.colonists() - expect.startsAbove()) / expect.colonistsPerMoralePoint();
        return new MoraleParts(balance.start().moraleBase(), sum(colony, BuildingType::morale),
                around.homesNearTown() + around.homesNearIndustry(),
                0 - needs.stream().mapToInt(Need::moraleLoss).sum(), 0 - crowd, colony.shortagePenalty());
    }

    /** The figures that a change is measured by, before any shortage and without the limits of morale. */
    private Effect totals(Colony colony) {
        var around = surroundings(colony);
        var parts = moraleParts(colony, around, needs(colony));
        return new Effect(around.income(), sum(colony, BuildingType::housing),
                sum(colony, BuildingType::electricity) + around.dustOnSolar(), sum(colony, BuildingType::water),
                parts.sum(), around.homesNearTown(), around.homesNearIndustry(), around.industryTogether(),
                around.dustOnSolar(), parts.needs());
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

    /** Buildings on the eight plots around this one. */
    private Stream<BuildingType> neighbours(Colony colony, int row, int col) {
        return colony.buildings().stream()
                .filter(b -> !b.isAt(row, col) && Math.abs(b.row() - row) <= 1 && Math.abs(b.col() - col) <= 1)
                .map(b -> type(b.type()).orElseThrow());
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
        return balance.building(id);
    }

    private static Optional<PlacedBuilding> buildingAt(Colony colony, int row, int col) {
        return colony.buildings().stream().filter(b -> b.isAt(row, col)).findFirst();
    }

    private static Colony with(Colony c, double money, int grid, List<PlacedBuilding> buildings) {
        return new Colony(c.id(), c.day(), money, c.colonists(), grid, c.shortagePenalty(), c.daysWithoutShortage(),
                buildings);
    }
}
