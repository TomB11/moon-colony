package com.mooncolony.rules;

import java.util.List;
import java.util.UUID;

/**
 * A saved game. Everything that can be worked out from these fields is in {@link ColonyStats}. {@code mission} is how
 * many missions have been paid, which is also the index of the current one. {@code examDays} counts the good days in a row
 * towards the exam at the end of the level, {@code finishedDay} is the day it was passed, or null, and
 * {@code finishSeen} says that the player has been told.
 */
public record Colony(
        UUID id,
        int day,
        double money,
        int colonists,
        int grid,
        double shortagePenalty,
        int daysWithoutShortage,
        int mission,
        boolean emergencyUsed,
        int examDays,
        Integer finishedDay,
        boolean finishSeen,
        List<PlacedBuilding> buildings) {

    /** Row and column are counted from the centre plot, where City Hall stands. */
    public record PlacedBuilding(String type, int row, int col, int level) {

        public PlacedBuilding(String type, int row, int col) {
            this(type, row, col, 1);
        }

        public boolean isAt(int row, int col) {
            return this.row == row && this.col == col;
        }
    }

    public Colony {
        buildings = List.copyOf(buildings);
    }

    /** A colony in the middle of the level. */
    public Colony(UUID id, int day, double money, int colonists, int grid, double shortagePenalty,
                  int daysWithoutShortage, int mission, boolean emergencyUsed, List<PlacedBuilding> buildings) {
        this(id, day, money, colonists, grid, shortagePenalty, daysWithoutShortage, mission, emergencyUsed, 0, null,
                false, buildings);
    }

    public Colony withBuildings(List<PlacedBuilding> buildings) {
        return with(money, grid, buildings);
    }

    Colony with(double money, int grid, List<PlacedBuilding> buildings) {
        return new Colony(id, day, money, colonists, grid, shortagePenalty, daysWithoutShortage, mission, emergencyUsed,
                examDays, finishedDay, finishSeen, buildings);
    }

    Colony nextDay(double money, double shortagePenalty, int daysWithoutShortage) {
        return new Colony(id, day + 1, money, colonists, grid, shortagePenalty, daysWithoutShortage, mission,
                emergencyUsed, examDays, finishedDay, finishSeen, buildings);
    }

    Colony withColonists(int colonists) {
        return new Colony(id, day, money, colonists, grid, shortagePenalty, daysWithoutShortage, mission, emergencyUsed,
                examDays, finishedDay, finishSeen, buildings);
    }

    Colony withExamDays(int examDays) {
        return new Colony(id, day, money, colonists, grid, shortagePenalty, daysWithoutShortage, mission, emergencyUsed,
                examDays, finishedDay, finishSeen, buildings);
    }

    /** {@code last} marks the mission that finishes the level. */
    Colony withMissionPaid(double reward, boolean last) {
        return new Colony(id, day, money + reward, colonists, grid, shortagePenalty, daysWithoutShortage, mission + 1,
                emergencyUsed, examDays, last ? (Integer) day : finishedDay, finishSeen, buildings);
    }

    Colony withEmergency(double amount) {
        return new Colony(id, day, money + amount, colonists, grid, shortagePenalty, daysWithoutShortage, mission,
                true, examDays, finishedDay, finishSeen, buildings);
    }

    /** Does nothing before the level is finished. */
    public Colony withFinishSeen() {
        return new Colony(id, day, money, colonists, grid, shortagePenalty, daysWithoutShortage, mission, emergencyUsed,
                examDays, finishedDay, finishedDay != null, buildings);
    }
}
