package com.mooncolony.rules;

import static com.mooncolony.rules.Balance.CITY_HALL;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.ToDoubleFunction;

import com.mooncolony.rules.Balance.BuildingType;
import com.mooncolony.rules.Balance.Expansion;
import com.mooncolony.rules.Colony.PlacedBuilding;
import com.mooncolony.rules.ColonyStats.ArrivalsStatus;
import com.mooncolony.rules.ColonyStats.ExpansionStatus;
import com.mooncolony.rules.ColonyStats.Supply;
import com.mooncolony.rules.RuleViolation.Code;

/** The rules of the game. Each action takes a colony and returns the changed one. */
public class ColonyRules {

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
        int reach = colony.grid() / 2;
        if (row < -reach || row > reach || col < -reach || col > reach) {
            throw new RuleViolation(Code.OUTSIDE_DOME);
        }
        if (buildingAt(colony, row, col).isPresent()) {
            throw new RuleViolation(Code.PLOT_TAKEN);
        }
        if (type.cost() > colony.money()) {
            throw new RuleViolation(Code.NOT_ENOUGH_MONEY);
        }
        var buildings = new ArrayList<>(colony.buildings());
        buildings.add(new PlacedBuilding(typeId, row, col));
        return with(colony, colony.money() - type.cost(), colony.grid(), buildings);
    }

    /** Raises a building one level on its own plot. City Hall can be upgraded too. */
    public Colony upgrade(Colony colony, int row, int col) {
        var placed = buildingAt(colony, row, col).orElseThrow(() -> new RuleViolation(Code.PLOT_EMPTY));
        if (placed.level() >= balance.upgrades().maxLevel()) {
            throw new RuleViolation(Code.TOP_LEVEL);
        }
        double cost = type(placed.type()).orElseThrow().upgradeCosts().get(placed.level() - 1);
        if (cost > colony.money()) {
            throw new RuleViolation(Code.NOT_ENOUGH_MONEY);
        }
        var upgraded = new PlacedBuilding(placed.type(), row, col, placed.level() + 1);
        var buildings = colony.buildings().stream().map(b -> b.isAt(row, col) ? upgraded : b).toList();
        return with(colony, colony.money() - cost, colony.grid(), buildings);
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
        var electricity = supply(colony, BuildingType::electricity, 0);
        var water = supply(colony, BuildingType::water, colony.colonists() * balance.waterPerColonist());
        boolean shortage = electricity.balance() < 0 || water.balance() < 0;

        double morale = Math.clamp(
                balance.start().moraleBase() + sum(colony, BuildingType::morale) + colony.shortagePenalty(), 0, 100);
        double earth = balance.earthSupport().perDay()
                + balance.earthSupport().perColonistPerDay() * colony.colonists();
        double mining = sum(colony, BuildingType::income)
                * (shortage ? balance.shortage().miningIncomeFactor() : 1);
        int housing = (int) sum(colony, BuildingType::housing);

        int arrivals = arrivals(colony.colonists(), housing, morale, shortage);
        return new ColonyStats(electricity, water, morale, earth, mining, housing, shortage, arrivals,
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

    private Supply supply(Colony colony, ToDoubleFunction<BuildingType> amount, double alsoUsed) {
        return new Supply(
                sum(colony, t -> Math.max(0, amount.applyAsDouble(t))),
                sum(colony, t -> Math.max(0, -amount.applyAsDouble(t))) + alsoUsed);
    }

    private double sum(Colony colony, ToDoubleFunction<BuildingType> amount) {
        return colony.buildings().stream()
                .mapToDouble(b -> amount.applyAsDouble(type(b.type()).orElseThrow())
                        * balance.upgrades().multiplier().get(b.level() - 1))
                .sum();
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
