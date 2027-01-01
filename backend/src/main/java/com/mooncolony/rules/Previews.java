package com.mooncolony.rules;

import java.util.List;

import com.mooncolony.rules.RuleViolation.Code;

/** What the player is told before paying. */
public final class Previews {

    private Previews() {
    }

    /**
     * A building on one plot. When it is not allowed there, {@code refusal} says why and {@code effect} is null;
     * {@code tooCloseTo} names the building that stands in the way.
     */
    public record PlotPreview(int row, int col, Code refusal, String tooCloseTo, Effect effect) {}

    public record UpgradePreview(double cost, List<Condition> conditions, Effect effect) {}

    public enum ConditionKind { CITY_HALL_LEVEL, COLONISTS, MORALE, GRID, BESIDE, HAS_BUILDING }

    /**
     * {@code of} holds categories for BESIDE, where any one is enough, and a building for HAS_BUILDING.
     * {@code later} marks what no colony can reach in this version of the game.
     */
    public record Condition(ConditionKind kind, double need, double have, List<String> of, boolean met,
                            boolean later) {}
}
