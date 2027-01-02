package com.mooncolony.rules;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import com.mooncolony.rules.Balance.Mission;
import com.mooncolony.rules.Colony.PlacedBuilding;
import com.mooncolony.rules.Missions.Progress;

import org.junit.jupiter.api.Test;

class MissionsTest {

    private final Balance balance = Balance.load();
    private final ColonyRules rules = new ColonyRules(balance, new ReleaseLimits(7, 5, Set.of()));
    private final Missions missions = new Missions(balance, rules::stats);
    private final Colony start = rules.newColony(UUID.randomUUID());

    @Test
    void startsWithTheFirstMissionAnd800() {
        var status = missions.status(start);
        assertThat(start.money()).isEqualTo(800);
        assertThat(status.number()).isEqualTo(1);
        assertThat(status.of()).isEqualTo(17);
        assertThat(status.id()).isEqualTo("two_homes");
        assertThat(status.reward()).isEqualTo(150);
        assertThat(status.progress()).containsExactly(new Progress("HAS", 0, 2));
    }

    @Test
    void paysAtOnceAndOpensTheNext() {
        var one = rules.build(start, "housing_module", 0, 1);
        assertThat(one.money()).isEqualTo(700);
        assertThat(missions.status(one).progress()).containsExactly(new Progress("HAS", 1, 2));
        var two = rules.build(one, "housing_module", 0, 2);
        assertThat(two.money()).isEqualTo(750);
        assertThat(missions.status(two).id()).isEqualTo("power_and_water");
    }

    @Test
    void paysEveryMissionAlreadyMet() {
        var settled = missions.settle(oldTown());
        assertThat(settled.money()).isEqualTo(150 + 200 + 200 + 200);
        assertThat(missions.status(settled).number()).isEqualTo(5);
        assertThat(missions.settle(settled)).isEqualTo(settled);
    }

    private static Colony oldTown() {
        return colony(0, 5, 0, at("housing_module", 0, 1, 1), at("shop", 0, 2, 1), at("housing_module", 1, 0, 1),
                at("solar_plant", -1, 0, 1), at("water_pump", -1, 1, 1), at("regolith_mine", 2, -2, 1));
    }

    @Test
    void aPaidMissionStaysPaid() {
        var two = rules.build(rules.build(start, "housing_module", 0, 1), "housing_module", 0, 2);
        var less = rules.demolish(two, 0, 2);
        assertThat(missions.status(less).number()).isEqualTo(2);
        assertThat(rules.build(less, "housing_module", 0, 2).money()).isEqualTo(700);
    }

    @Test
    void upgradedHomesCountForHappyHome() {
        int happyHome = index("happy_home");
        var upgraded = at("housing_module", 0, 1, 2);
        var shop = at("shop", 0, 2, 1);
        assertThat(missions.settle(colony(0, 5, happyHome, upgraded, shop)).mission()).isEqualTo(happyHome);
        assertThat(missions.settle(colony(0, 5, happyHome, upgraded, shop, at("park", 1, 1, 1))).mission())
                .isGreaterThan(happyHome);
    }

    @Test
    void aSmallHappyHomeIsNotEnoughForALaterMission() {
        int second = index("happy_home_2");
        assertThat(missions.settle(colony(0, 5, second, at("housing_module", 0, 1, 1), at("shop", 0, 2, 1)))
                .mission()).isEqualTo(second);
    }

    @Test
    void colonistsAndMoraleAreBothNeeded() {
        int growing = index("growing_town");
        var happy = new PlacedBuilding[] {at("housing_module", 0, 1, 1), at("shop", 0, 2, 1)};
        assertThat(missions.settle(colony(0, 19, growing, happy)).mission()).isEqualTo(growing);
        assertThat(missions.settle(colony(0, 20, growing, happy[0])).mission()).isEqualTo(growing);
        assertThat(missions.settle(colony(0, 20, growing, happy)).mission()).isGreaterThan(growing);
    }

    @Test
    void officeStarsNeedAnOffice() {
        int office = index("office_stars");
        var fourStars = colony(0, 5, office, at("shop", 1, 1, 1), at("housing_module", 0, 1, 1),
                at("housing_module", 1, 0, 1));
        assertThat(missions.settle(fourStars).mission()).isEqualTo(office);
        int any = index("four_stars");
        assertThat(missions.settle(new Colony(fourStars.id(), 10, 0, 5, 5, 0, 0, any, false, fourStars.buildings()))
                .mission()).isGreaterThan(any);
    }

    @Test
    void afterTheLastMissionNothingMoreIsPaid() {
        var done = colony(5, 5, balance.missions().size());
        assertThat(missions.status(done)).isNull();
        assertThat(missions.settle(done)).isEqualTo(done);
    }

    @Test
    void earthSendsNothingByTheDay() {
        var colony = start;
        for (int i = 0; i < 5; i++) {
            colony = rules.advanceDay(colony);
        }
        assertThat(colony.money()).isEqualTo(800);
    }

    @Test
    void emergencyComesOnce() {
        var saved = rules.advanceDay(colony(249, 5, 0));
        assertThat(saved.money()).isEqualTo(549);
        assertThat(saved.emergencyUsed()).isTrue();
        var poorAgain = new Colony(saved.id(), 11, 249, 5, 5, 0, 0, 0, true, saved.buildings());
        assertThat(rules.advanceDay(poorAgain).money()).isEqualTo(249);
    }

    @Test
    void emergencyComesOnceWhenTheColonyLosesMoney() {
        // The shop earns 7 and costs 5, the park costs 2 and the pump 3.
        var losing = colony(100, 5, balance.missions().size(), at("shop", 1, 1, 1), at("park", -2, -2, 1),
                at("water_pump", 2, -2, 1));
        assertThat(rules.stats(losing).income()).isPositive();
        var saved = rules.advanceDay(losing);
        assertThat(saved.money()).isEqualTo(397);
        assertThat(rules.advanceDay(saved).money()).isEqualTo(394);
    }

    @Test
    void noEmergencyWithIncomeOrEnoughMoney() {
        assertThat(rules.advanceDay(colony(250, 5, 0)).emergencyUsed()).isFalse();
        assertThat(rules.advanceDay(colony(0, 5, 0, at("shop", 1, 1, 1))).emergencyUsed()).isFalse();
    }

    @Test
    void aMissionPaidTheSameDayMakesTheEmergencyNeedless() {
        var homes = colony(0, 5, 0, at("housing_module", 0, 1, 1), at("housing_module", 0, 2, 1),
                at("solar_plant", 1, 0, 1), at("water_pump", 1, 1, 1));
        var next = rules.advanceDay(homes);
        assertThat(next.money()).isEqualTo(350);
        assertThat(next.emergencyUsed()).isFalse();
    }

    private static final int EXAM = 16;

    /** Offices that earn {@code 3 * 260} beside a park, and a home with a shop and a school: morale 70. */
    private static Colony examTown(int colonists, int examDays) {
        var town = List.of(at("city_hall", 0, 0, 3), at("housing_module", 1, 1, 1), at("shop", 1, 2, 1),
                at("school", 1, 0, 1), at("company_hq", -2, 2, 1), at("restaurant", -2, 3, 1), at("park", -2, 1, 1),
                at("company_hq", -3, 1, 1), at("shop", -1, 2, 1), at("company_hq", -3, 3, 1), at("park", -3, 2, 1),
                at("solar_plant", 4, 4, 3), at("solar_plant", 4, 3, 3), at("solar_plant", 4, 2, 3),
                at("water_pump", 4, 1, 3), at("water_pump", 4, 0, 3));
        return new Colony(UUID.randomUUID(), 139, 1000, colonists, 9, 0, 9, EXAM, false, examDays, null, false, town);
    }

    private double have(Colony colony, String kind) {
        return missions.status(colony).progress().stream().filter(p -> p.kind().equals(kind)).findFirst()
                .orElseThrow().have();
    }

    @Test
    void examCountsOnlyDaysInARow() {
        var colony = examTown(95, 0);
        assertThat(missions.status(colony).id()).isEqualTo("self_reliant");
        assertThat(missions.status(colony).progress()).extracting(Progress::kind)
                .containsExactly("COLONISTS", "MORALE", "INCOME", "SUPPLY", "DAYS");
        for (int day = 1; day <= 9; day++) {
            colony = rules.advanceDay(colony);
            assertThat(have(colony, "DAYS")).isEqualTo(day);
        }
        assertThat(colony.finishedDay()).isNull();
        colony = rules.advanceDay(colony);
        assertThat(missions.status(colony)).isNull();
        assertThat(colony.finishedDay()).isEqualTo(149);
    }

    @Test
    void examDoesNotAdvanceOnActions() {
        var colony = rules.build(examTown(95, 9), "park", -4, -4);
        assertThat(have(colony, "DAYS")).isEqualTo(9);
        assertThat(colony.finishedDay()).isNull();
    }

    @Test
    void aBadDayStartsTheExamAgain() {
        assertThat(rules.advanceDay(examTown(60, 9)).examDays()).isZero();
        assertThat(rules.advanceDay(rules.demolish(examTown(95, 9), 1, 2)).examDays()).isZero();
        var dark = rules.demolish(rules.demolish(examTown(95, 9), 4, 4), 4, 3);
        assertThat(rules.stats(dark).shortage()).isTrue();
        assertThat(rules.advanceDay(dark).examDays()).isZero();
    }

    @Test
    void finishingRatesTheDay() {
        var level = balance.level();
        assertThat(level.stars(level.threeStarsDay())).isEqualTo(3);
        assertThat(level.stars(level.threeStarsDay() + 1)).isEqualTo(2);
        assertThat(level.stars(level.twoStarsDay())).isEqualTo(2);
        assertThat(level.stars(level.twoStarsDay() + 1)).isEqualTo(1);
    }

    @Test
    void finishedLevelStaysFinished() {
        var done = rules.advanceDay(examTown(95, 9));
        var later = rules.advanceDay(rules.demolish(done, 1, 1));
        assertThat(later.finishedDay()).isEqualTo(done.finishedDay());
        assertThat(missions.status(later)).isNull();
    }

    private int index(String id) {
        return balance.missions().stream().map(Mission::id).toList().indexOf(id);
    }

    private static Colony colony(double money, int colonists, int mission, PlacedBuilding... more) {
        var buildings = new ArrayList<>(List.of(at("city_hall", 0, 0, 1)));
        buildings.addAll(List.of(more));
        return new Colony(UUID.randomUUID(), 10, money, colonists, 5, 0, 0, mission, false, buildings);
    }

    private static PlacedBuilding at(String type, int row, int col, int level) {
        return new PlacedBuilding(type, row, col, level);
    }
}
