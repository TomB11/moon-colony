package com.mooncolony.rules;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Figures calculated from a colony, never stored. */
public record ColonyStats(
        Supply electricity,
        Supply water,
        double morale,
        MoraleParts moraleParts,
        List<Need> needs,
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

    /** What morale is made of. The sum can pass 0 and 100, morale itself cannot. */
    public record MoraleParts(double base, double buildings, double surroundings, double needs, double expectations,
                              double shortage) {

        double sum() {
            return base + buildings + surroundings + needs + expectations + shortage;
        }
    }

    /** {@code moraleLoss} is zero or more; the colonists ask for it once there are {@code startsAt} of them. */
    public record Need(String id, int startsAt, int served, int moraleLoss) {}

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
