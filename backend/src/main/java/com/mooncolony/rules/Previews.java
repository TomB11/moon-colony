package com.mooncolony.rules;

import java.util.List;

import com.mooncolony.rules.RuleViolation.Code;
import com.mooncolony.rules.Town.HomeMood;
import com.mooncolony.rules.Town.Stars;

/** What the player is told before paying. */
public final class Previews {

    private Previews() {
    }

    /**
     * A building on one plot. When it is not allowed there, {@code refusal} says why and {@code effect} is null;
     * {@code tooCloseTo} names the building that stands in the way. {@code home} and {@code stars} are what the new
     * building would have itself, null when that does not concern it.
     */
    public record PlotPreview(int row, int col, Code refusal, String tooCloseTo, Effect effect, HomeMood home,
                              Stars stars, List<NeighbourChange> neighbours) {

        static PlotPreview refused(int row, int col, Code refusal, String tooCloseTo) {
            return new PlotPreview(row, col, refusal, tooCloseTo, null, null, null, List.of());
        }
    }

    /** {@code home} is the mood after the upgrade, when the home asks for more; null when it is not a home. */
    public record UpgradePreview(double cost, List<Condition> conditions, Effect effect, HomeMood home,
                                 List<NeighbourChange> neighbours) {}

    /** A standing building whose morale or stars would change. Morale is null without a home, stars without stars. */
    public record NeighbourChange(String type, int row, int col, Double moraleFrom, Double moraleTo,
                                  Integer starsFrom, Integer starsTo) {}

    public enum ConditionKind { CITY_HALL_LEVEL, COLONISTS, MORALE, GRID, HAS_BUILDING, HOME_MORALE, STARS }

    /**
     * {@code of} holds the building for HAS_BUILDING.
     * {@code later} marks what no colony can reach in this version of the game.
     */
    public record Condition(ConditionKind kind, double need, double have, List<String> of, boolean met,
                            boolean later) {}
}
