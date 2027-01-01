package com.mooncolony.rules;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.mooncolony.rules.Balance.BuildingType;
import com.mooncolony.rules.Colony.PlacedBuilding;
import com.mooncolony.rules.ColonyStats.ArrivalsStatus;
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
    void upgradingMultipliesEveryFigureOnTheSamePlot() {
        var mine = rules.build(colony(1130, 5, 5, 0), "regolith_mine", 1, 1);
        var level2 = rules.upgrade(mine, 1, 1);
        assertThat(level2.money()).isEqualTo(500);
        assertThat(level2.buildings()).hasSize(2);
        assertThat(rules.stats(level2).miningIncome()).isEqualTo(40);
        assertThat(rules.stats(level2).electricity().used()).isEqualTo(8);
        assertThat(rules.stats(level2).morale()).isEqualTo(54);

        var level3 = rules.upgrade(level2, 1, 1);
        assertThat(level3.money()).isZero();
        assertThat(rules.stats(level3).morale()).isEqualTo(51);
        assertRefused(Code.TOP_LEVEL, () -> rules.upgrade(level3, 1, 1));
        assertRefused(Code.NOT_ENOUGH_MONEY, () -> rules.upgrade(level3, 0, 0));
        assertRefused(Code.PLOT_EMPTY, () -> rules.upgrade(level3, 2, 2));
        assertThat(rules.demolish(level3, 1, 1).money()).isEqualTo((250 + 380 + 500) / 2.0);
    }

    @Test
    void cityHallCanBeUpgraded() {
        var upgraded = rules.stats(rules.upgrade(start, 0, 0));
        assertThat(upgraded.electricity().produced()).isEqualTo(20);
        assertThat(upgraded.housing()).isEqualTo(10);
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
        String[] town = {"solar_plant", "water_pump", "shop", "park"};
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(2000, 19, 5, 5, town)));
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(1999, 20, 5, 5, town)));
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(2000, 20, 5, 4, town)));
        assertRefused(Code.EXPANSION_NOT_READY,
                () -> rules.expand(colony(2000, 20, 5, 5, "solar_plant", "water_pump", "shop")));

        var expanded = rules.expand(colony(2000, 20, 5, 5, town));
        assertThat(expanded.grid()).isEqualTo(7);
        assertThat(expanded.money()).isZero();
        assertThat(rules.stats(expanded).expansion()).isNull();
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(expanded));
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
