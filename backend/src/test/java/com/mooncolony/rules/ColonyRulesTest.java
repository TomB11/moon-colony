package com.mooncolony.rules;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.tuple;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import com.mooncolony.rules.Balance.BuildingType;
import com.mooncolony.rules.Colony.PlacedBuilding;
import com.mooncolony.rules.ColonyStats.ArrivalsStatus;
import com.mooncolony.rules.Previews.Condition;
import com.mooncolony.rules.Previews.ConditionKind;
import com.mooncolony.rules.Previews.NeighbourChange;
import com.mooncolony.rules.Previews.PlotPreview;
import com.mooncolony.rules.RuleViolation.Code;

import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

class ColonyRulesTest {

    /** Past the last mission, so that rewards do not mix into the figures. */
    private static final int ALL_PAID = Balance.load().missions().size();

    private final ColonyRules rules = new ColonyRules(Balance.load(),
            new ReleaseLimits(9, 5, Set.of("school", "small_office", "office_tower", "company_hq")));
    private final Colony start = rules.newColony(UUID.randomUUID());

    @Test
    void offersOfficesAndSchoolButNoOtherLaterBuilding() {
        assertThat(rules.availableBuildings()).extracting(BuildingType::id).containsExactlyInAnyOrder("city_hall",
                "solar_plant", "water_pump", "housing_module", "shop", "restaurant", "park", "regolith_mine", "school",
                "small_office", "office_tower", "company_hq");
        assertRefused(Code.BUILDING_LOCKED, () -> rules.build(town(5000, 5, 7), "hospital", 1, 1));
    }

    @Test
    void officesAndSchoolWaitForTheSevenDome() {
        for (String type : List.of("school", "small_office")) {
            assertRefused(Code.BUILDING_LOCKED, () -> rules.build(town(5000, 5, 5), type, 1, 1));
            assertThat(rules.build(town(5000, 5, 7), type, 1, 1).buildings()).hasSize(2);
        }
    }

    @Test
    void officesComeInOrder() {
        assertRefused(Code.REQUIRES_BUILDING, () -> rules.build(town(9000, 5, 7), "office_tower", 1, 1));
        var small = town(9000, 5, 7, at("small_office", 1, 1));
        assertRefused(Code.REQUIRES_BUILDING, () -> rules.build(small, "company_hq", 1, 2));
        assertThat(rules.build(rules.build(small, "office_tower", 1, 2), "company_hq", 1, 3).buildings()).hasSize(4);
    }

    @Test
    void officeEarnsByItsCompanions() {
        var office = at("small_office", 1, 1);
        assertThat(rules.contribution(town(0, 5, 7, office), office).income()).isEqualTo(37);
        var busy = town(0, 5, 7, office, at("restaurant", 0, 1), at("park", 1, 0), at("shop", 1, 2),
                at("solar_plant", -2, -2));
        assertThat(rules.stars(busy, office).count()).isEqualTo(5);
        assertThat(rules.stars(busy, at("restaurant", 0, 1)).companions()).isEqualTo(1);
        assertThat(rules.stats(busy).income()).isEqualTo(Math.floor(75 + 18 + 7.5));
    }

    @Test
    void levelThreeIsReachable() {
        var hall = new PlacedBuilding("city_hall", 0, 0, 2);
        var solar = new PlacedBuilding("solar_plant", 3, 3, 2);
        var buildings = List.of(hall, solar, at("housing_module", 1, 0), at("shop", 1, 1), at("school", 2, 0));
        var nine = new Colony(UUID.randomUUID(), 10, 9000, 70, 9, 0, 0, ALL_PAID, false, buildings);
        var grown = rules.upgrade(nine, 0, 0);
        assertThat(rules.previewUpgrade(nine, hall).conditions()).noneMatch(Condition::later);
        assertThat(rules.upgrade(grown, 3, 3).buildings()).contains(new PlacedBuilding("solar_plant", 3, 3, 3));
        assertRefused(Code.UPGRADE_CONDITIONS, () -> rules.upgrade(rules.demolish(grown, 2, 0), 3, 3));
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
        assertThat(built.money()).isEqualTo(550);
        assertThat(rules.demolish(built, 1, 1).money()).isEqualTo(675);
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
    void minesSolarAndBansStillCountDiagonals() {
        var town = town(1000, 5, 5, at("regolith_mine", 0, -2));
        var mines = rules.previewPlots(town, "regolith_mine");
        assertThat(mines).hasSize(25);
        assertThat(on(mines, 1, -2).effect().income()).isEqualTo(Math.floor(2 * 19.8) - 18);
        assertThat(on(mines, 1, -2).effect().industryTogether()).isEqualTo(3);
        assertThat(on(mines, 1, 1).tooCloseTo()).isEqualTo("city_hall");
        assertThat(on(mines, 0, 0).refusal()).isEqualTo(Code.PLOT_TAKEN);
        assertThat(on(rules.previewPlots(town, "solar_plant"), 1, -1).effect().electricity()).isEqualTo(10);
    }

    @Test
    void previewNamesNeighboursThatChange() {
        var town = town(1000, 5, 5, at("housing_module", 1, 1), at("park", -2, -2));
        var shops = rules.previewPlots(town, "shop");
        var beside = on(shops, 1, 2);
        assertThat(beside.stars().count()).isEqualTo(3);
        assertThat(beside.home()).isNull();
        assertThat(beside.neighbours()).containsExactly(
                new NeighbourChange("housing_module", 1, 1, 40.0, 65.0, null, null));
        assertThat(beside.effect().morale()).isEqualTo(25);
        assertThat(on(shops, 2, 2).neighbours()).isEmpty();
        assertThat(on(shops, -2, -1).neighbours()).containsExactly(
                new NeighbourChange("park", -2, -2, null, null, 2, 3));
        assertThat(on(rules.previewPlots(town, "housing_module"), 1, 2).home().missing()).containsExactly("shop");
    }

    @Test
    void upgradePreviewSaysWhatTheHomeWillWantNext() {
        var home = at("housing_module", 1, 1);
        var next = rules.previewUpgrade(town(1000, 15, 5, home, at("shop", 1, 2)), home).home();
        assertThat(next.missing()).containsExactly("park");
        assertThat(next.morale()).isEqualTo(55);
    }

    @Test
    void sumsUpWhatHomesMiss() {
        var homes = rules.stats(town(0, 5, 5, at("housing_module", 1, 1), at("shop", 1, 2),
                at("housing_module", -1, 0), new PlacedBuilding("housing_module", -1, -1, 2))).homes();
        assertThat(homes.total()).isEqualTo(3);
        assertThat(homes.satisfied()).isEqualTo(1);
        assertThat(homes.missing()).isEqualTo(Map.of("shop", 2, "park", 1));
    }

    @Test
    void cityHallAsksForColonistsAndMoraleAndLimitsTheOthers() {
        var hall = new PlacedBuilding("city_hall", 0, 0);
        PlacedBuilding[] happy = {at("shop", 1, 1), at("housing_module", 1, 0)};
        assertRefused(Code.UPGRADE_CONDITIONS, () -> rules.upgrade(town(5000, 14, 5, happy), 0, 0));
        assertRefused(Code.NOT_ENOUGH_MONEY, () -> rules.upgrade(town(499, 15, 5, happy), 0, 0));
        var ready = town(5000, 15, 5, happy);
        assertRefused(Code.UPGRADE_CONDITIONS, () -> rules.upgrade(ready, 1, 0));

        var grown = rules.upgrade(ready, 0, 0);
        assertThat(grown.money()).isEqualTo(4500);
        assertThat(rules.stats(grown).electricity().produced()).isEqualTo(20);
        var bigger = rules.upgrade(grown, 1, 0);
        assertThat(rules.stats(bigger).housing()).isEqualTo(10 + 8);
        assertThat(rules.demolish(bigger, 1, 0).money()).isEqualTo(4350 + (100 + 150) / 2.0);
        assertRefused(Code.PLOT_EMPTY, () -> rules.upgrade(bigger, 2, 2));

        assertThat(rules.previewUpgrade(ready, hall).effect().housing()).isEqualTo(5);
        assertThat(rules.previewUpgrade(grown, new PlacedBuilding("city_hall", 0, 0, 2)).conditions())
                .filteredOn(c -> c.kind() == ConditionKind.GRID).extracting(Condition::met, Condition::later)
                .containsExactly(tuple(false, false));
        assertThat(rules.previewUpgrade(grown, new PlacedBuilding("city_hall", 0, 0, 3))).isNull();
    }

    @Test
    void homeUpgradesAtMorale60And80() {
        var home = at("housing_module", 1, 0);
        var shop = at("shop", 1, 1);
        assertThat(homeCondition(-6, home, shop)).extracting(Condition::have, Condition::met)
                .containsExactly(59.0, false);
        assertThat(homeCondition(-5, home, shop)).extracting(Condition::have, Condition::met)
                .containsExactly(60.0, true);
        var second = new PlacedBuilding("housing_module", 1, 0, 2);
        var park = at("park", 2, 0);
        assertThat(homeCondition(-1, second, shop, park)).extracting(Condition::need, Condition::met)
                .containsExactly(80.0, false);
        assertThat(homeCondition(0, second, shop, park)).extracting(Condition::need, Condition::met)
                .containsExactly(80.0, true);
    }

    private Condition homeCondition(double penalty, PlacedBuilding home, PlacedBuilding... more) {
        var t = town(5000, 15, 5, Stream.concat(Stream.of(home), Stream.of(more)).toArray(PlacedBuilding[]::new));
        var short_ = new Colony(t.id(), t.day(), t.money(), t.colonists(), t.grid(), penalty, 0, ALL_PAID, false,
                t.buildings());
        return rules.previewUpgrade(short_, home).conditions().stream()
                .filter(c -> c.kind() == ConditionKind.HOME_MORALE).findFirst().orElseThrow();
    }

    @Test
    void starsAllowUpgrades() {
        var home = at("housing_module", 1, 0);
        var other = at("housing_module", 2, 1);
        assertThat(starCondition(1)).extracting(Condition::have, Condition::need, Condition::met)
                .containsExactly(2.0, 3.0, false);
        assertThat(starCondition(1, home).met()).isTrue();
        assertThat(starCondition(2, home)).extracting(Condition::have, Condition::need, Condition::met)
                .containsExactly(3.0, 4.0, false);
        assertThat(starCondition(2, home, other).met()).isTrue();
    }

    private Condition starCondition(int level, PlacedBuilding... more) {
        var shop = new PlacedBuilding("shop", 1, 1, level);
        var t = town(5000, 15, 5, Stream.concat(Stream.of(shop), Stream.of(more)).toArray(PlacedBuilding[]::new));
        return rules.previewUpgrade(t, shop).conditions().stream()
                .filter(c -> c.kind() == ConditionKind.STARS).findFirst().orElseThrow();
    }

    @Test
    void levelsStayWhenNeighboursLeave() {
        var grown = town(0, 15, 5, new PlacedBuilding("housing_module", 1, 0, 2), at("shop", 1, 1));
        assertThat(rules.demolish(grown, 1, 1).buildings())
                .contains(new PlacedBuilding("housing_module", 1, 0, 2));
    }

    @Test
    void shortageAfterAnUpgradeLowersHomesButCanBeRepaired() {
        var home = at("housing_module", 1, 0);
        // City Hall gives 10 electricity; 2 + 2 + 3 mines of 4 use 16.
        var colony = town(1000, 5, 5, home, at("shop", 1, 1), at("regolith_mine", -2, -2),
                at("regolith_mine", -2, -1), at("regolith_mine", -2, 0));
        for (int i = 0; i < 3; i++) {
            colony = rules.advanceDay(colony);
        }
        assertThat(rules.mood(colony, home).shortage()).isEqualTo(-6);
        assertThat(colony.buildings()).contains(home);
        colony = rules.build(colony, "solar_plant", 2, 2);
        for (int i = 0; i < 3; i++) {
            colony = rules.advanceDay(colony);
        }
        assertThat(rules.mood(colony, home).shortage()).isZero();
    }

    @Test
    void upkeepGrowsWithLevelAndCityHallIsFree() {
        assertThat(rules.stats(town(0, 5, 5)).upkeep()).isZero();
        assertThat(rules.stats(town(0, 5, 5, at("shop", 1, 1), at("housing_module", 1, 0))).upkeep()).isEqualTo(7);
        assertThat(rules.stats(town(0, 5, 5, new PlacedBuilding("shop", 1, 1, 3))).upkeep()).isEqualTo(15);
    }

    @Test
    void shortageHalvesEarningsButNotUpkeep() {
        // City Hall gives 10 electricity and three mines use 12.
        var mines = town(100, 5, 7, at("regolith_mine", 3, 3), at("regolith_mine", -3, -3),
                at("regolith_mine", 3, -3));
        var stats = rules.stats(mines);
        assertThat(stats.shortage()).isTrue();
        assertThat(stats.income()).isEqualTo(27);
        assertThat(stats.upkeep()).isEqualTo(12);
        assertThat(stats.net()).isEqualTo(15);
        assertThat(rules.advanceDay(mines).money()).isEqualTo(115);
    }

    /** Six parks far apart: nothing comes in and, with the supplies, 18 goes out each day. */
    private static Colony parks(double money, double penalty) {
        var t = town(money, 0, 7, at("park", 3, 3), at("park", 3, 1), at("park", 3, -1), at("park", -3, 3),
                at("park", -3, 1), at("park", -3, -1), new PlacedBuilding("solar_plant", 0, 3, 1),
                new PlacedBuilding("water_pump", 0, -3, 1));
        return new Colony(t.id(), t.day(), money, 0, 7, penalty, 4, ALL_PAID, true, t.buildings());
    }

    @Test
    void moneyStopsAtZero() {
        assertThat(rules.stats(parks(20, 0)).net()).isEqualTo(-18);
        assertThat(rules.advanceDay(parks(20, 0)).money()).isEqualTo(2);
        assertThat(rules.advanceDay(parks(5, 0)).money()).isZero();
    }

    @Test
    void anUnpaidDayLowersMoraleAndBreaksCalmDays() {
        var paid = rules.advanceDay(parks(18, 0));
        assertThat(paid.shortagePenalty()).isZero();
        assertThat(paid.daysWithoutShortage()).isEqualTo(5);
        var unpaid = rules.advanceDay(parks(17, 0));
        assertThat(unpaid.shortagePenalty()).isEqualTo(-2);
        assertThat(unpaid.daysWithoutShortage()).isZero();
        assertThat(rules.advanceDay(parks(0, -30)).shortagePenalty()).isEqualTo(-30);
    }

    @Test
    void unpaidAndShortageTogetherCountOnce() {
        var both = town(0, 30, 5, at("park", 1, 1));
        assertThat(rules.stats(both).shortage()).isTrue();
        assertThat(rules.stats(both).unpaid()).isTrue();
        assertThat(rules.advanceDay(both).shortagePenalty()).isEqualTo(-2);
    }

    @Test
    void moraleComesBackWhenUpkeepIsPaid() {
        assertThat(rules.advanceDay(parks(100, -5)).shortagePenalty()).isEqualTo(-3);
    }

    @Test
    void saysHowLongMoneyLasts() {
        assertThat(rules.stats(parks(60, 0)).moneyLastsDays()).isEqualTo(3);
        assertThat(rules.stats(parks(60, 0)).unpaid()).isFalse();
        assertThat(rules.stats(parks(9, 0)).moneyLastsDays()).isZero();
        assertThat(rules.stats(parks(9, 0)).unpaid()).isTrue();
        assertThat(rules.stats(town(0, 5, 5)).moneyLastsDays()).isNull();
    }

    @Test
    void aBusinessWithOneStarEarnsNoMoreThanItsUpkeep() {
        var balance = Balance.load();
        for (var type : rules.availableBuildings()) {
            if (balance.stars().rules().containsKey(type.id()) && type.income() > 0) {
                assertThat(type.income() * 0.5).as(type.id()).isLessThanOrEqualTo(type.upkeep());
                assertThat(type.income()).as(type.id()).isGreaterThan(type.upkeep());
            }
        }
    }

    @Test
    void previewsTellTheUpkeep() {
        var colony = town(1000, 5, 5, at("shop", 1, 1));
        assertThat(on(rules.previewPlots(colony, "park"), 2, 2).effect().upkeep()).isEqualTo(-2);
        assertThat(rules.previewUpgrade(colony, at("shop", 1, 1)).effect().upkeep()).isEqualTo(-5);
        assertThat(rules.contribution(colony, at("shop", 1, 1)).upkeep()).isEqualTo(-5);
    }

    @Test
    void contributionIsWhatTheColonyWouldLose() {
        var shop = at("shop", 1, 1);
        var gives = rules.contribution(town(0, 10, 5, shop, at("housing_module", 1, 0)), shop);
        assertThat(gives.morale()).isEqualTo(25);
        assertThat(gives.income()).isEqualTo(10);
    }

    @Test
    void saysWhyNobodyArrives() {
        assertThat(rules.stats(start).arrivalsStatus()).isEqualTo(ArrivalsStatus.NO_HOUSING);
        var home = at("housing_module", 0, 1);
        assertThat(rules.stats(town(0, 5, 5, home, at("shop", 0, 2))).arrivalsStatus())
                .isEqualTo(ArrivalsStatus.ARRIVING);
        assertThat(rules.stats(town(0, 5, 5, home)).arrivalsStatus()).isEqualTo(ArrivalsStatus.LOW_MORALE);
        assertThat(rules.stats(colony(0, 5, 5, 0, "regolith_mine", "regolith_mine", "regolith_mine"))
                .arrivalsStatus()).isEqualTo(ArrivalsStatus.SHORTAGE);
    }

    @Test
    void domeGrowsToNineAndStops() {
        // The home stands beside the shop.
        String[] town = {"solar_plant", "water_pump", "housing_module", "shop"};
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(2500, 19, 5, 5, town)));
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(2499, 20, 5, 5, town)));
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(2500, 20, 5, 4, town)));
        assertRefused(Code.EXPANSION_NOT_READY,
                () -> rules.expand(colony(2500, 20, 5, 5, "solar_plant", "water_pump", "housing_module")));

        var expanded = rules.expand(colony(2500, 20, 5, 5, town));
        assertThat(expanded.grid()).isEqualTo(7);
        assertThat(expanded.money()).isZero();
        assertThat(rules.stats(expanded).expansion().to()).isEqualTo(9);
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(expanded));

        String[] larger = {"solar_plant", "school", "housing_module", "shop"};
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(colony(10000, 59, 7, 5, larger)));
        var nine = rules.expand(colony(10000, 60, 7, 5, larger));
        assertThat(nine.grid()).isEqualTo(9);
        assertThat(rules.stats(nine).expansion()).isNull();
        assertRefused(Code.EXPANSION_NOT_READY, () -> rules.expand(nine));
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
        return new Colony(UUID.randomUUID(), 10, money, colonists, grid, 0, 0, ALL_PAID, false, buildings);
    }

    private static Colony colony(double money, int colonists, int grid, int calmDays, String... types) {
        var buildings = new ArrayList<>(List.of(new PlacedBuilding("city_hall", 0, 0)));
        for (int i = 0; i < types.length; i++) {
            buildings.add(new PlacedBuilding(types[i], 1 + i / 5, i % 5 - 2));
        }
        return new Colony(UUID.randomUUID(), 10, money, colonists, grid, 0, calmDays, ALL_PAID,
                false, buildings);
    }

    private static void assertRefused(Code code, ThrowingCallable action) {
        assertThatExceptionOfType(RuleViolation.class).isThrownBy(action)
                .satisfies(e -> assertThat(e.code()).isEqualTo(code));
    }
}
