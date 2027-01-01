package com.mooncolony.rules;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Figures calculated from a colony, never stored. */
public record ColonyStats(
        Supply electricity,
        Supply water,
        double morale,
        double earthIncome,
        double miningIncome,
        int housing,
        boolean shortage,
        int arrivalsPerDay,
        ArrivalsStatus arrivalsStatus,
        ExpansionStatus expansion) {

    public record Supply(double produced, double used) {

        @JsonProperty
        public double balance() {
            return produced - used;
        }
    }

    public enum ArrivalsStatus { ARRIVING, LEAVING, SHORTAGE, LOW_MORALE, NO_HOUSING }

    /** Null on {@link ColonyStats} when the dome cannot grow any further. */
    public record ExpansionStatus(int to, int colonists, double morale, double cost, int basicNeedsDays,
                                  boolean colonistsMet, boolean moraleMet, boolean basicNeedsMet, boolean costMet) {

        @JsonProperty
        public boolean ready() {
            return colonistsMet && moraleMet && basicNeedsMet && costMet;
        }
    }

    @JsonProperty
    public double income() {
        return earthIncome + miningIncome;
    }
}
