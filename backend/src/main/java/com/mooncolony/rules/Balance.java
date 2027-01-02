package com.mooncolony.rules;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.IntStream;

import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

/** Every number in the game, read from {@code balance.json}. */
public record Balance(
        Start start,
        Time time,
        Emergency emergency,
        List<Mission> missions,
        Level level,
        double waterPerColonist,
        Arrivals arrivals,
        LowMorale lowMorale,
        Shortage shortage,
        double demolishRefund,
        int basicNeedsDays,
        Upgrades upgrades,
        Homes homes,
        Stars stars,
        Neighbours neighbours,
        Reach reach,
        List<PlacementBan> placementBans,
        UpgradeConditions upgradeConditions,
        List<Expansion> expansions,
        List<BuildingType> buildings) {

    public static final String CITY_HALL = "city_hall";

    public record Start(double money, double moraleBase, int colonists, int grid) {}

    public record Time(double secondsPerDay, List<Integer> speeds) {}

    /** Money that Earth sends once to a colony that gains nothing in a day and has less than {@code moneyBelow}. */
    public record Emergency(double moneyBelow, double amount) {}

    /**
     * A task and its reward. Every field that is not null has to be met. {@code homeLevel} asks for a home of at least
     * that level which misses nothing; {@code starsCategory} narrows {@code stars} to one category. {@code income} is
     * after upkeep. With {@code days}, everything has to be met at the end of that many days in a row, without a shortage.
     */
    public record Mission(String id, double reward, Map<String, Integer> has, Integer colonists, Double morale,
                          Integer cityHall, Integer grid, Integer homeLevel, Integer stars, String starsCategory,
                          Double income, Integer days) {}

    /** The last days on which the finished level is still worth three and two stars. */
    public record Level(int threeStarsDay, int twoStarsDay) {

        public int stars(int day) {
            return day <= threeStarsDay ? 3 : day <= twoStarsDay ? 2 : 1;
        }
    }

    public record Arrivals(double minMorale, int basePerDay, int extraPerColonists, double highMorale,
                           int highMoraleBonus) {}

    public record LowMorale(double leaveBelow, double leaveSharePerDay, int minColonists) {}

    public record Shortage(double moralePerDay, double moraleFloor, double recoveryPerDay,
                           double incomeFactor) {}

    /** {@code multiplier} holds, for each level, how many times the level 1 figures count. */
    public record Upgrades(int maxLevel, List<Double> multiplier) {}

    /**
     * What the morale of a home is made of. A home asks for as many of {@code wants} as its level. {@code parkMorale}
     * goes by the stars of the park and {@code schoolMorale} by the level of the school.
     */
    public record Homes(double base, List<String> wants, double serviceMorale, List<Double> parkMorale,
                        double missingMorale, double industryMorale, List<Double> schoolMorale) {}

    /** {@code earningFactor} holds what part of its income a building earns with 1 star, 2 stars and so on. */
    public record Stars(int start, int max, int maxFromHomes, int perIndustry, List<Double> earningFactor,
                        Map<String, StarRule> rules) {}

    /** Each group of {@code companions} adds one star when any building of it stands beside. */
    public record StarRule(boolean homes, List<List<String>> companions) {}

    /** A plot as seen from a building. */
    public record Offset(int row, int col) {}

    /**
     * How many plots around it a building changes at each level. {@code helpful} says which buildings help their
     * surroundings; mines harm theirs, and all others leave them alone.
     */
    public record Reach(List<String> helpful, List<Integer> help, List<Integer> harm) {

        public List<Offset> plots(BuildingType type, int level) {
            int plots = size(type, level);
            return IntStream.rangeClosed(-2, 2).boxed()
                    .flatMap(row -> IntStream.rangeClosed(-2, 2).mapToObj(col -> new Offset(row, col)))
                    .filter(o -> covers(plots, Math.abs(o.row()), Math.abs(o.col())))
                    .toList();
        }

        /** Whether a building changes the plot that lies this far from it. */
        public boolean covers(BuildingType type, int level, int down, int across) {
            return covers(size(type, level), Math.abs(down), Math.abs(across));
        }

        private int size(BuildingType type, int level) {
            if (type.category().equals("industry")) {
                return harm.get(level - 1);
            }
            return helpful.stream().anyMatch(type::matches) ? help.get(level - 1) : 0;
        }

        private static boolean covers(int plots, int down, int across) {
            int far = Math.max(down, across);
            return far > 0 && far <= 2 && switch (plots) {
                case 0 -> false;
                case 4 -> down + across == 1;
                case 8 -> far == 1;
                case 12 -> far == 1 || down + across == 2;
                case 24 -> true;
                default -> throw new IllegalArgumentException("No shape of " + plots + " plots");
            };
        }
    }

    /** What mines do to each other when they touch, and to solar plants within their reach. */
    public record Neighbours(double industryIncomeBonusPerIndustryNeighbour, double industryIncomeBonusMax,
                             double solarElectricityLossBesideIndustryPerLevel) {}

    /** Two kinds of building that may not touch. Each side is a building id or {@code category:} and a category. */
    public record PlacementBan(String building, String notBeside) {

        public boolean separates(BuildingType a, BuildingType b) {
            return a.matches(building) && b.matches(notBeside) || b.matches(building) && a.matches(notBeside);
        }
    }

    /**
     * For each kind of building, what is needed before a level. The keys are the levels. {@code stars} goes before the
     * category for every building that has stars.
     */
    public record UpgradeConditions(Map<Integer, UpgradeCondition> cityHall, Map<Integer, UpgradeCondition> housing,
                                    Map<Integer, UpgradeCondition> services, Map<Integer, UpgradeCondition> stars,
                                    Map<Integer, UpgradeCondition> industry,
                                    Map<Integer, UpgradeCondition> utilities) {

        public UpgradeCondition of(BuildingType type, boolean hasStars, int level) {
            var levels = hasStars ? stars : switch (type.category()) {
                case "control" -> cityHall;
                case "housing" -> housing;
                case "services" -> services;
                case "industry" -> industry;
                case "utilities" -> utilities;
                default -> throw new IllegalArgumentException(type.category());
            };
            return levels.get(level);
        }
    }

    /** Fields are null when they do not matter. {@code homeMorale} and {@code stars} are of the building itself. */
    public record UpgradeCondition(Integer colonists, Double morale, Integer grid, Double homeMorale, Integer stars,
                                   String hasBuilding) {}

    public record Expansion(int from, int to, int colonists, double morale, double cost) {}

    /**
     * Figures at level 1. {@code upkeep} is paid every day. Electricity and water are positive when produced and negative when used. {@code upgradeCosts}
     * are the prices of level 2, level 3 and so on. {@code requiresBuilding} may be null.
     */
    public record BuildingType(String id, String nameEn, String nameSk, String category, int unlock, double cost,
                               double income, double upkeep, double electricity, double water, int housing,
                               List<Double> upgradeCosts, String requiresBuilding) {

        /** {@code rule} is a building id, or {@code category:} and a category. */
        public boolean matches(String rule) {
            return rule.equals(id) || rule.equals("category:" + category);
        }
    }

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
