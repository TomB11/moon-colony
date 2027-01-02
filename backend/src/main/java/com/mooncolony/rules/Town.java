package com.mooncolony.rules;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import com.mooncolony.rules.Balance.BuildingType;
import com.mooncolony.rules.Colony.PlacedBuilding;

/**
 * What the buildings of a colony do to each other. Services help and mines harm everything within their reach, which
 * grows with their level. Mines help each other on the eight plots around, whatever their level.
 */
public class Town {

    private static final String HOUSING = "housing";
    private static final String INDUSTRY = "industry";
    private static final String PARK = "park";
    private static final String SCHOOL = "school";
    private static final String SOLAR_PLANT = "solar_plant";

    /** No building reaches further than this many plots, along a row or a column. */
    private static final int FARTHEST = 2;

    private final Balance balance;
    private final Colony colony;
    /** The colony never changes, so everything about a building is worked out once. */
    private final Standing[][] plots;
    private final int middle;

    public Town(Balance balance, Colony colony) {
        this.balance = balance;
        this.colony = colony;
        middle = FARTHEST + colony.buildings().stream()
                .mapToInt(b -> Math.max(Math.abs(b.row()), Math.abs(b.col()))).max().orElse(0);
        plots = new Standing[2 * middle + 1][2 * middle + 1];
        for (var b : colony.buildings()) {
            plots[middle + b.row()][middle + b.col()] = new Standing(b, balance.building(b.type()).orElseThrow());
        }
    }

    private static class Standing {

        final PlacedBuilding building;
        final BuildingType type;
        HomeMood mood;
        Stars stars;

        Standing(PlacedBuilding building, BuildingType type) {
            this.building = building;
            this.type = type;
        }
    }

    private Standing at(PlacedBuilding b) {
        return plots[middle + b.row()][middle + b.col()];
    }

    /**
     * How the people of one home feel. {@code wants} are the buildings they ask for at this level and {@code missing}
     * those that do not reach them. The other figures are the parts that morale is made of, next to its base.
     */
    public record HomeMood(double morale, List<String> wants, List<String> missing, double services, double unmet,
                           double school, double industry, double shortage) {}

    /** {@code homes}, {@code companions} and {@code industry} say what added and what took stars. */
    public record Stars(int count, int homes, int companions, int industry, double earningFactor) {}

    /** Null when the building is not a home. */
    public HomeMood mood(PlacedBuilding home) {
        var standing = at(home);
        if (standing.mood == null) {
            standing.mood = feel(home);
        }
        return standing.mood;
    }

    private HomeMood feel(PlacedBuilding home) {
        if (!type(home).category().equals(HOUSING)) {
            return null;
        }
        var rule = balance.homes();
        var beside = helpersOf(home);
        var wants = rule.wants().subList(0, Math.min(home.level(), rule.wants().size()));
        var missing = new ArrayList<String>();
        double services = 0;
        for (var want : wants) {
            var found = beside.stream().filter(b -> b.type().equals(want)).toList();
            if (found.isEmpty()) {
                missing.add(want);
            } else if (want.equals(PARK)) {
                services += rule.parkMorale().get(found.stream().mapToInt(p -> stars(p).count()).max().orElseThrow() - 1);
            } else {
                services += rule.serviceMorale();
            }
        }
        double unmet = missing.isEmpty() ? 0 : rule.missingMorale() * missing.size();
        double school = beside.stream().filter(b -> b.type().equals(SCHOOL)).mapToInt(PlacedBuilding::level).max()
                .stream().mapToDouble(level -> rule.schoolMorale().get(level - 1)).findFirst().orElse(0);
        double industry = minesSpoiling(home) > 0 ? rule.industryMorale() : 0;
        double morale = rule.base() + services + unmet + school + industry + colony.shortagePenalty();
        return new HomeMood(Math.clamp(morale, 0, 100), wants, List.copyOf(missing), services, unmet, school,
                industry, colony.shortagePenalty());
    }

    /** Null when the building has no stars. */
    public Stars stars(PlacedBuilding building) {
        var standing = at(building);
        if (standing.stars == null) {
            standing.stars = rate(building);
        }
        return standing.stars;
    }

    private Stars rate(PlacedBuilding building) {
        var rule = balance.stars().rules().get(building.type());
        if (rule == null) {
            return null;
        }
        var beside = helpersOf(building).stream().map(this::type).toList();
        int homes = rule.homes() ? (int) Math.min(balance.stars().maxFromHomes(),
                near(building).stream().filter(b -> type(b).category().equals(HOUSING) && reaches(building, b)).count()) : 0;
        int companions = (int) rule.companions().stream()
                .filter(group -> beside.stream().anyMatch(t -> group.stream().anyMatch(t::matches))).count();
        int industry = balance.stars().perIndustry() * (int) minesSpoiling(building);
        int count = Math.clamp(balance.stars().start() + homes + companions + industry, 1, balance.stars().max());
        return new Stars(count, homes, companions, industry, balance.stars().earningFactor().get(count - 1));
    }

    /** The average of all homes. Before the first one stands, the newcomers are in good spirits. */
    public double morale() {
        return colony.buildings().stream().map(this::mood).filter(m -> m != null).mapToDouble(HomeMood::morale)
                .average().orElse(balance.start().moraleBase());
    }

    /** What all businesses earn in a day without a shortage, in whole coins. */
    public double income() {
        // The small addition keeps sums such as 21.999999 from losing a whole coin.
        return Math.floor(colony.buildings().stream().mapToDouble(b -> plainIncome(b) * earningFactor(b)).sum() + 1e-9);
    }

    /** The part of the income that mines earn by helping each other. */
    public double industryTogether() {
        var mines = colony.buildings().stream().filter(b -> type(b).category().equals(INDUSTRY)).toList();
        return Math.floor(mines.stream().mapToDouble(b -> plainIncome(b) * earningFactor(b)).sum() + 1e-9)
                - mines.stream().mapToDouble(this::plainIncome).sum();
    }

    /** Electricity that solar plants lose to the dust of mines; zero or less. */
    public double dustOnSolar() {
        return 0 - colony.buildings().stream().filter(b -> b.type().equals(SOLAR_PLANT) && minesSpoiling(b) > 0)
                .mapToDouble(b -> balance.neighbours().solarElectricityLossBesideIndustryPerLevel() * b.level()).sum();
    }

    /** Buildings on the eight plots around this one. */
    public Stream<PlacedBuilding> around(int row, int col) {
        return colony.buildings().stream().filter(
                b -> !b.isAt(row, col) && Math.abs(b.row() - row) <= 1 && Math.abs(b.col() - col) <= 1);
    }

    private double plainIncome(PlacedBuilding b) {
        return type(b).income() * balance.upgrades().multiplier().get(b.level() - 1);
    }

    private double earningFactor(PlacedBuilding b) {
        if (type(b).category().equals(INDUSTRY)) {
            return 1 + Math.min(balance.neighbours().industryIncomeBonusMax(),
                    balance.neighbours().industryIncomeBonusPerIndustryNeighbour() * minesTouching(b));
        }
        var stars = stars(b);
        return stars == null ? 1 : stars.earningFactor();
    }

    private long minesTouching(PlacedBuilding b) {
        return around(b.row(), b.col()).filter(n -> type(n).category().equals(INDUSTRY)).count();
    }

    private long minesSpoiling(PlacedBuilding b) {
        return near(b).stream().filter(n -> type(n).category().equals(INDUSTRY) && reaches(n, b)).count();
    }

    /** Services, parks, schools and offices that have this building within their reach. */
    private List<PlacedBuilding> helpersOf(PlacedBuilding b) {
        return near(b).stream().filter(n -> !type(n).category().equals(INDUSTRY) && reaches(n, b)).toList();
    }

    /** Buildings close enough to matter, this one included. */
    private List<PlacedBuilding> near(PlacedBuilding b) {
        var near = new ArrayList<PlacedBuilding>();
        for (int row = middle + b.row() - FARTHEST; row <= middle + b.row() + FARTHEST; row++) {
            for (int col = middle + b.col() - FARTHEST; col <= middle + b.col() + FARTHEST; col++) {
                if (plots[row][col] != null) {
                    near.add(plots[row][col].building);
                }
            }
        }
        return near;
    }

    private boolean reaches(PlacedBuilding from, PlacedBuilding to) {
        return balance.reach().covers(type(from), from.level(), to.row() - from.row(), to.col() - from.col());
    }

    private BuildingType type(PlacedBuilding b) {
        return at(b).type;
    }
}
