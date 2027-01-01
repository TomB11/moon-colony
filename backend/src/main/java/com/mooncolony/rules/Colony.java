package com.mooncolony.rules;

import java.util.List;
import java.util.UUID;

/** A saved game. Everything that can be worked out from these fields is in {@link ColonyStats}. */
public record Colony(
        UUID id,
        int day,
        double money,
        int colonists,
        int grid,
        double shortagePenalty,
        int daysWithoutShortage,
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
}
