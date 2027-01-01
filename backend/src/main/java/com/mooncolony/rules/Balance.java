package com.mooncolony.rules;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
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
        Needs needs,
        Neighbours neighbours,
        Expectations expectations,
        List<PlacementBan> placementBans,
        UpgradeConditions upgradeConditions,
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

    /** {@code startsAt} holds, for each need, the number of colonists at which they begin to ask for it. */
    public record Needs(int maxMoraleLoss, Map<String, Integer> startsAt) {}

    /** What buildings do to the eight plots around them. */
    public record Neighbours(double homeBesideServiceOrLeisureMorale, double homeBesideIndustryMorale,
                             double industryIncomeBonusPerIndustryNeighbour, double industryIncomeBonusMax,
                             double solarElectricityLossBesideIndustryPerLevel) {}

    /** A bigger colony is harder to please. */
    public record Expectations(int startsAbove, int colonistsPerMoralePoint) {}

    /** Two kinds of building that may not touch. Each side is a building id or {@code category:} and a category. */
    public record PlacementBan(String building, String notBeside) {

        public boolean separates(BuildingType a, BuildingType b) {
            return matches(building, a) && matches(notBeside, b) || matches(building, b) && matches(notBeside, a);
        }

        private static boolean matches(String rule, BuildingType type) {
            return rule.equals(type.id()) || rule.equals("category:" + type.category());
        }
    }

    /** For each kind of building, what the colony needs before a level. The keys are the levels. */
    public record UpgradeConditions(Map<Integer, UpgradeCondition> cityHall, Map<Integer, UpgradeCondition> housing,
                                    Map<Integer, UpgradeCondition> services, Map<Integer, UpgradeCondition> leisure,
                                    Map<Integer, UpgradeCondition> industry,
                                    Map<Integer, UpgradeCondition> utilities) {

        public UpgradeCondition of(BuildingType type, int level) {
            var levels = switch (type.category()) {
                case "control" -> cityHall;
                case "housing" -> housing;
                case "services" -> services;
                case "leisure" -> leisure;
                case "industry" -> industry;
                case "utilities" -> utilities;
                default -> throw new IllegalArgumentException(type.category());
            };
            return levels.get(level);
        }
    }

    /** Fields are null when they do not matter. {@code besideAny} and {@code besideAll} hold categories. */
    public record UpgradeCondition(Integer colonists, Double morale, Integer grid, List<String> besideAny,
                                   List<String> besideAll, String hasBuilding) {}

    /** How many colonists a building serves with one of their needs. */
    public record Serves(String need, int colonists) {}

    public record Expansion(int from, int to, int colonists, double morale, double cost) {}

    /**
     * Figures at level 1. Electricity and water are positive when produced and negative when used. {@code upgradeCosts}
     * are the prices of level 2, level 3 and so on. {@code requiresBuilding} and {@code serves} may be null.
     */
    public record BuildingType(String id, String nameEn, String nameSk, String category, int unlock, double cost,
                               double income, double electricity, double water, double morale, int housing,
                               List<Double> upgradeCosts, String requiresBuilding, Serves serves) {}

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
