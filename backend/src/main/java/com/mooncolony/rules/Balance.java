package com.mooncolony.rules;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Optional;

import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

/** Every number in the game, read from {@code balance.json}. */
public record Balance(
        Start start,
        Time time,
        EarthSupport earthSupport,
        double waterPerColonist,
        Arrivals arrivals,
        LowMorale lowMorale,
        Shortage shortage,
        double demolishRefund,
        int basicNeedsDays,
        Upgrades upgrades,
        List<Expansion> expansions,
        List<BuildingType> buildings) {

    public static final String CITY_HALL = "city_hall";

    public record Start(double money, double moraleBase, int colonists, int grid) {}

    public record Time(double secondsPerDay, List<Integer> speeds) {}

    public record EarthSupport(double perDay, double perColonistPerDay) {}

    public record Arrivals(double minMorale, int basePerDay, int extraPerColonists, double highMorale,
                           int highMoraleBonus) {}

    public record LowMorale(double leaveBelow, double leaveSharePerDay, int minColonists) {}

    public record Shortage(double moralePerDay, double moraleFloor, double recoveryPerDay,
                           double miningIncomeFactor) {}

    /** {@code multiplier} holds, for each level, how many times the level 1 figures count. */
    public record Upgrades(int maxLevel, List<Double> multiplier) {}

    public record Expansion(int from, int to, int colonists, double morale, double cost) {}

    /**
     * Figures at level 1. Electricity and water are positive when produced and negative when used. {@code upgradeCosts}
     * are the prices of level 2, level 3 and so on.
     */
    public record BuildingType(String id, String nameEn, String nameSk, String category, int unlock, double cost,
                               double income, double electricity, double water, double morale, int housing,
                               List<Double> upgradeCosts) {}

    public static Balance load() {
        var mapper = JsonMapper.builder()
                .propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE)
                .build();
        try (InputStream in = Balance.class.getResourceAsStream("/balance.json")) {
            return mapper.readValue(in, Balance.class);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public Optional<BuildingType> building(String id) {
        return buildings.stream().filter(b -> b.id().equals(id)).findFirst();
    }

    public Optional<Expansion> expansionFrom(int grid) {
        return expansions.stream().filter(e -> e.from() == grid).findFirst();
    }
}
