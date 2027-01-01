package com.mooncolony.rules;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.mooncolony.rules.Colony.PlacedBuilding;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class TownTest {

    private static final PlacedBuilding HOME = at("housing_module", 1, 1, 1);

    private final Balance balance = Balance.load();

    @Test
    void homeCountsOnlyFourSides() {
        var served = town(HOME, at("shop", 1, 2, 1)).mood(HOME);
        assertThat(served.morale()).isEqualTo(65);
        assertThat(served.missing()).isEmpty();

        var alone = town(HOME, at("shop", 2, 2, 1)).mood(HOME);
        assertThat(alone.morale()).isEqualTo(40);
        assertThat(alone.missing()).containsExactly("shop");
    }

    @Test
    void onlyHomesHaveAMoodAndOnlyRatedBuildingsHaveStars() {
        var shop = at("shop", 1, 2, 1);
        var town = town(HOME, shop);
        assertThat(town.mood(shop)).isNull();
        assertThat(town.stars(HOME)).isNull();
    }

    @Test
    void homeWantsMoreWithEachLevel() {
        assertThat(wants(1)).containsExactly("shop");
        assertThat(wants(2)).containsExactly("shop", "park");
        assertThat(wants(3)).containsExactly("shop", "park", "restaurant");
    }

    private List<String> wants(int level) {
        var home = at("housing_module", 1, 1, level);
        return town(home).mood(home).wants();
    }

    @Test
    void servesAHomeThatHasEverything() {
        var home = at("housing_module", 1, 1, 3);
        var mood = town(home, at("shop", 1, 2, 1), at("park", 2, 1, 1), at("restaurant", 1, 0, 1)).mood(home);
        assertThat(mood.missing()).isEmpty();
        // The park has 3 stars: 2 to start with and one for the home.
        assertThat(mood.morale()).isEqualTo(50 + 15 + 15 + 15);
    }

    @Test
    void bestParkCountsOnceByItsStars() {
        var home = at("housing_module", 1, 1, 2);
        var shop = at("shop", 1, 2, 1);
        var goodPark = at("park", 2, 1, 1);
        assertThat(town(home, shop, goodPark).mood(home).morale()).isEqualTo(80);
        // The mine spoils only the second park and not the home.
        var worse = town(home, shop, goodPark, at("park", 1, 0, 1), at("regolith_mine", 2, -1, 1));
        assertThat(worse.stars(at("park", 1, 0, 1)).count()).isEqualTo(2);
        assertThat(worse.mood(home).morale()).isEqualTo(80);
    }

    @Test
    void industrySpoilsAHomeOnceAlsoDiagonally() {
        var mood = town(HOME, at("shop", 1, 2, 1), at("regolith_mine", 2, 0, 1), at("regolith_mine", 0, 2, 1))
                .mood(HOME);
        assertThat(mood.industry()).isEqualTo(-15);
        assertThat(mood.morale()).isEqualTo(50);
    }

    @ParameterizedTest
    @CsvSource({"1, 70", "2, 75", "3, 80"})
    void schoolHelpsButIsNeverMissing(int level, double morale) {
        var mood = town(HOME, at("shop", 1, 2, 1), at("school", 2, 1, level)).mood(HOME);
        assertThat(mood.morale()).isEqualTo(morale);
        assertThat(mood.missing()).isEmpty();
    }

    @Test
    void schoolCountsOnlyOnFourSides() {
        assertThat(town(HOME, at("school", 2, 2, 1)).mood(HOME).school()).isZero();
    }

    @Test
    void moraleIsTheAverageOfHomesAndSixtyWithoutThem() {
        assertThat(town(HOME, at("shop", 1, 2, 1), at("housing_module", -2, -2, 1)).morale()).isEqualTo(52.5);
        assertThat(town().morale()).isEqualTo(60);
        assertThat(new Town(balance, colony(-10)).morale()).isEqualTo(60);
        assertThat(new Town(balance, colony(-10, HOME)).morale()).isEqualTo(30);
    }

    @Test
    void moraleStaysWithinItsLimits() {
        var spoiled = new Town(balance, colony(-30, HOME, at("regolith_mine", 2, 2, 1)));
        assertThat(spoiled.mood(HOME).morale()).isZero();
        var home = at("housing_module", 1, 1, 3);
        var spoilt = town(home, at("shop", 1, 2, 1), at("park", 2, 1, 1), at("restaurant", 1, 0, 1),
                at("school", 0, 1, 3));
        assertThat(spoilt.mood(home).morale()).isEqualTo(100);
    }

    @Test
    void starsStayBetweenOneAndFive() {
        var shop = at("shop", 1, 1, 1);
        assertThat(town(shop).stars(shop).count()).isEqualTo(2);
        assertThat(town(shop, at("housing_module", 0, 1, 1), at("housing_module", 1, 0, 1),
                at("housing_module", 1, 2, 1), at("park", 2, 1, 1)).stars(shop).count()).isEqualTo(5);
        assertThat(town(shop, at("regolith_mine", 2, 0, 1), at("regolith_mine", 2, 1, 1),
                at("regolith_mine", 2, 2, 1)).stars(shop).count()).isEqualTo(1);
    }

    @Test
    void homesAndCompanionsCountOnFourSidesMinesOnEight() {
        var shop = at("shop", 1, 1, 1);
        assertThat(town(shop, at("housing_module", 2, 2, 1), at("park", 2, 0, 1)).stars(shop).count()).isEqualTo(2);
        assertThat(town(shop, at("regolith_mine", 2, 2, 1)).stars(shop).count()).isEqualTo(1);
    }

    @Test
    void oneKindOfCompanionCountsOnce() {
        var shop = at("shop", 1, 1, 1);
        assertThat(town(shop, at("park", 2, 1, 1), at("restaurant", 1, 2, 1)).stars(shop).companions()).isEqualTo(1);
    }

    @Test
    void starsSetEarnings() {
        var shop = at("shop", 1, 1, 1);
        var homeA = at("housing_module", 0, 1, 1);
        var homeB = at("housing_module", 1, 0, 1);
        assertThat(town(shop, at("regolith_mine", 2, 2, 1)).income()).isEqualTo(5 + 20);
        assertThat(town(shop).income()).isEqualTo(7);
        assertThat(town(shop, homeA).income()).isEqualTo(10);
        assertThat(town(shop, homeA, homeB).income()).isEqualTo(12);
        assertThat(town(shop, homeA, homeB, at("park", 2, 1, 1)).income()).isEqualTo(15);
        assertThat(town(at("shop", 1, 1, 2), homeA).income()).isEqualTo(20);
        assertThat(town(at("restaurant", 1, 1, 1), homeA).income()).isEqualTo(15);
    }

    private Town town(PlacedBuilding... buildings) {
        return new Town(balance, colony(0, buildings));
    }

    private static Colony colony(double penalty, PlacedBuilding... more) {
        var buildings = new ArrayList<>(List.of(at("city_hall", 0, 0, 1)));
        buildings.addAll(List.of(more));
        return new Colony(UUID.randomUUID(), 10, 0, 5, 7, penalty, 0, 0, false, buildings);
    }

    private static PlacedBuilding at(String type, int row, int col, int level) {
        return new PlacedBuilding(type, row, col, level);
    }
}
