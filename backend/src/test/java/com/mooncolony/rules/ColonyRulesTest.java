package com.mooncolony.rules;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.tuple;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.mooncolony.rules.Balance.BuildingType;
import com.mooncolony.rules.Colony.PlacedBuilding;
import com.mooncolony.rules.ColonyStats.ArrivalsStatus;
import com.mooncolony.rules.ColonyStats.Need;
import com.mooncolony.rules.Previews.Condition;
import com.mooncolony.rules.Previews.ConditionKind;
import com.mooncolony.rules.Previews.PlotPreview;
import com.mooncolony.rules.RuleViolation.Code;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

class ColonyRulesTest {

    private final ColonyRules rules = new ColonyRules(Balance.load(), new ReleaseLimits(7, 5));
    private final Colony start = rules.newColony(UUID.randomUUID());

    @Test
    void firstVersionOffersTheEightStartingBuildings() {
        assertThat(rules.availableBuildings()).extracting(BuildingType::id).containsExactly("city_hall", "solar_plant",
                "water_pump", "housing_module", "shop", "restaurant", "park", "regolith_mine");
    }

    @Test
    void cityHallStartsInTheCentreAndStaysThere() {
        assertThat(start.buildings()).containsExactly(new PlacedBuilding("city_hall", 0, 0));
        assertRefused(Code.CITY_HALL_FIXED, () -> rules.demolish(start, 0, 0));
        assertRefused(Code.CITY_HALL_FIXED, () -> rules.build(start, "city_hall", 1, 1));
    }

    @Test
    void refusesBuildingWhereOrWhatIsNotAllowed() {
        assertRefused(Code.PLOT_TAKEN, () -> rules.build(start, "park", 0, 0));
        assertRefused(Code.OUTSIDE_DOME, () -> rules.build(start, "park", 3, 0));
        assertRefused(Code.OUTSIDE_DOME, () -> rules.build(start, "park", 0, -3));
        assertRefused(Code.BUILDING_LOCKED, () -> rules.build(start, "hospital", 1, 1));
        assertRefused(Code.UNKNOWN_BUILDING, () -> rules.build(start, "castle", 1, 1));
        assertRefused(Code.NOT_ENOUGH_MONEY, () -> rules.build(colony(249, 5, 5, 0), "shop", 1, 1));
    }

    @Test
    void demolishingRefundsHalfTheCost() {
        var built = rules.build(start, "shop", 1, 1);
        assertThat(built.money()).isEqualTo(750);
        assertThat(rules.demolish(built, 1, 1).money()).isEqualTo(875);
        assertRefused(Code.PLOT_EMPTY, () -> rules.demolish(built, 2, 2));
    }

    @Test
    void mineCannotTouchCityHallAndReactorCannotTouchHomesWhicheverComesFirst() {
        assertRefused(Code.TOO_CLOSE, () -> rules.build(start, "regolith_mine", 1, 1));
        assertThat(rules.build(start, "regolith_mine", 1, 2).buildings()).hasSize(2);

        var all = new ColonyRules(Balance.load(), ReleaseLimits.NONE);
        var homes = town(9000, 5, 9, at("housing_module", 3, 3), at("water_recycler", -3, -3));
        assertRefused(Code.TOO_CLOSE, () -> all.build(homes, "nuclear_plant", 4, 4));
        var reactor = town(9000, 5, 9, at("nuclear_plant", 3, 3));
        assertRefused(Code.TOO_CLOSE, () -> all.build(reactor, "housing_module", 4, 4));
        assertRefused(Code.REQUIRES_BUILDING, () -> all.build(reactor, "nuclear_plant", -3, -3));
    }

    @Test
    void saysWhatABuildingWouldDoOnEachPlot() {
        var town = town(1000, 5, 5, at("shop", 0, 1), at("regolith_mine", 0, -2));
        var homes = rules.previewPlots(town, "housing_module");
        assertThat(homes).hasSize(25);
        assertThat(on(homes, 1, 1).effect().morale()).isEqualTo(1);
        assertThat(on(homes, 1, -1).effect().morale()).isEqualTo(-2);
        assertThat(on(homes, 1, 0).effect().homesNearTown()).isEqualTo(1);
        assertThat(on(homes, 2, 0).effect().morale()).isZero();
        assertThat(on(homes, 0, 0).refusal()).isEqualTo(Code.PLOT_TAKEN);

        var mines = rules.previewPlots(town, "regolith_mine");
        assertThat(on(mines, 1, -2).effect().income()).isEqualTo(20 + 2 + 2);
        assertThat(on(mines, 1, -2).effect().industryTogether()).isEqualTo(4);
        assertThat(on(mines, 1, 0).tooCloseTo()).isEqualTo("city_hall");
        assertThat(on(rules.previewPlots(town, "solar_plant"), 1, -1).effect().electricity()).isEqualTo(10);
    }

    @Test
    void unmetNeedsAndABiggerColonyLowerMorale() {
        assertThat(rules.stats(town(0, 9, 5)).needs()).extracting(Need::moraleLoss).containsExactly(0, 0);
        assertThat(rules.stats(town(0, 10, 5)).needs()).extracting(Need::id, Need::moraleLoss)
                .containsExactly(tuple("food_shopping", 10), tuple("leisure", 0));

        var parts = rules.stats(town(0, 25, 5, at("shop", 1, 1))).moraleParts();
        assertThat(parts.needs()).isEqualTo(-2 - 10);
        assertThat(parts.expectations()).isEqualTo(-1);
        assertThat(rules.stats(town(0, 25, 5, at("shop", 1, 1))).morale()).isEqualTo(60 + 3 - 12 - 1);
    }

    @Test
    void needsThatNothingInThisVersionServesDoNotCount() {
        assertThat(rules.stats(town(0, 60, 7)).needs()).extracting(Need::id)
                .containsExactly("food_shopping", "leisure");
    }

    @Test
    void upgradingAsksForMoreThanMoney() {
        var hall = new PlacedBuilding("city_hall", 0, 0);
        assertRefused(Code.UPGRADE_CONDITIONS, () -> rules.upgrade(town(5000, 14, 5, at("shop", 1, 1)), 0, 0));
        var ready = town(5000, 15, 5, at("shop", 1, 1), at("housing_module", 1, 0), at("housing_module", -1, 0));
        assertRefused(Code.UPGRADE_CONDITIONS, () -> rules.upgrade(ready, 1, 0));
        assertRefused(Code.NOT_ENOUGH_MONEY,
                () -> rules.upgrade(town(499, 15, 5, at("shop", 1, 1)), 0, 0));

        var grown = rules.upgrade(ready, 0, 0);
        assertThat(grown.money()).isEqualTo(4500);
        assertThat(rules.stats(grown).electricity().produced()).isEqualTo(20);
        var bigger = rules.upgrade(grown, 1, 0);
        assertThat(rules.stats(bigger).housing()).isEqualTo(10 + 8 + 4);
        assertThat(rules.demolish(bigger, 1, 0).money()).isEqualTo(4350 + (100 + 150) / 2.0);
        // No shop or park beside the other home.
        assertRefused(Code.UPGRADE_CONDITIONS, () -> rules.upgrade(bigger, -1, 0));
        assertRefused(Code.PLOT_EMPTY, () -> rules.upgrade(bigger, 2, 2));

        assertThat(rules.previewUpgrade(ready, hall).effect().housing()).isEqualTo(5);
        assertThat(rules.previewUpgrade(grown, new PlacedBuilding("city_hall", 0, 0, 2)).conditions())
                .filteredOn(Condition::later).extracting(Condition::kind).containsExactly(ConditionKind.GRID);
        assertThat(rules.previewUpgrade(grown, new PlacedBuilding("city_hall", 0, 0, 3))).isNull();
    }

    @Test
    void contributionIsWhatTheColonyWouldLose() {
        var shop = at("shop", 1, 1);
        var gives = rules.contribution(town(0, 10, 5, shop, at("housing_module", 1, 0)), shop);
        assertThat(gives.morale()).isEqualTo(3 + 1 + 10);
        assertThat(gives.needs()).isEqualTo(10);
        assertThat(gives.homesNearTown()).isEqualTo(1);
    }

    @Test
    void saysWhyNobodyArrives() {
        assertThat(rules.stats(start).arrivalsStatus()).isEqualTo(ArrivalsStatus.NO_HOUSING);
        assertThat(rules.stats(rules.build(start, "housing_module", 0, 1)).arrivalsStatus())
                .isEqualTo(ArrivalsStatus.ARRIVING);
        assertThat(rules.stats(colony(0, 5, 5, 0, "regolith_mine", "regolith_mine", "regolith_mine"))
                .arrivalsStatus()).isEqualTo(ArrivalsStatus.SHORTAGE);
        assertThat(rules.stats(colony(0, 5, 5, 0, "solar_plant", "regolith_mine", "regolith_mine", "regolith_mine",
                "regolith_mine")).arrivalsStatus()).isEqualTo(ArrivalsStatus.LOW_MORALE);
    }

    @Test
    void domeExpandsOnceEveryConditionIsMetAndStopsAtTheReleaseLimit() {
        String[] town = {"solar_plant", "water_pump", "shop", "park", "restaurant"};
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(2000, 19, 5, 5, town)));
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(1999, 20, 5, 5, town)));
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(2000, 20, 5, 4, town)));
        assertRefused(Code.EXPANSION_NOT_READY,
                () -> rules.expand(colony(2000, 20, 5, 5, "solar_plant", "water_pump")));

        var expanded = rules.expand(colony(2000, 20, 5, 5, town));
        assertThat(expanded.grid()).isEqualTo(7);
        assertThat(expanded.money()).isZero();
        assertThat(rules.stats(expanded).expansion()).isNull();
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(expanded));
    }

    private static PlacedBuilding at(String type, int row, int col) {
        return new PlacedBuilding(type, row, col);
    }

    private static PlotPreview on(List<PlotPreview> plots, int row, int col) {
        return plots.stream().filter(p -> p.row() == row && p.col() == col).findFirst().orElseThrow();
    }

    private static Colony town(double money, int colonists, int grid, PlacedBuilding... more) {
        var buildings = new ArrayList<>(List.of(at("city_hall", 0, 0)));
        buildings.addAll(List.of(more));
        return new Colony(UUID.randomUUID(), 10, money, colonists, grid, 0, 0, buildings);
    }

    private static Colony colony(double money, int colonists, int grid, int calmDays, String... types) {
        var buildings = new ArrayList<>(List.of(new PlacedBuilding("city_hall", 0, 0)));
        for (int i = 0; i < types.length; i++) {
            buildings.add(new PlacedBuilding(types[i], 1 + i / 5, i % 5 - 2));
        }
        return new Colony(UUID.randomUUID(), 10, money, colonists, grid, 0, calmDays, buildings);
    }

    private static void assertRefused(Code code, ThrowingCallable action) {
        assertThatExceptionOfType(RuleViolation.class).isThrownBy(action)
                .satisfies(e -> assertThat(e.code()).isEqualTo(code));
    }
}
