package com.mooncolony.rules;

import java.util.Map;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * Figures calculated from a colony, never stored. {@code income} is what buildings earn and {@code upkeep} what they
 * cost. {@code moneyLastsDays} is null unless the colony loses money.
 */
public record ColonyStats(
        Supply electricity,
        Supply water,
        double morale,
        Homes homes,
        double income,
        double upkeep,
        Integer moneyLastsDays,
        boolean unpaid,
        int housing,
        boolean shortage,
        int arrivalsPerDay,
        ArrivalsStatus arrivalsStatus,
        ExpansionStatus expansion) {

    /** What is left of the income, or missing, each day. */
    @JsonProperty
    public double net() {
        return income - upkeep;
    }

    public record Supply(double produced, double used) {

        @JsonProperty
        public double balance() {
            return produced - used;
        }
    }

    /** {@code missing} says, for each building that homes ask for in vain, how many of them do. */
    public record Homes(int total, int satisfied, Map<String, Integer> missing) {}

    public enum ArrivalsStatus { ARRIVING, LEAVING, SHORTAGE, LOW_MORALE, NO_HOUSING }

    /** Null on {@link ColonyStats} when the dome cannot grow any further. */
    public record ExpansionStatus(int to, int colonists, double morale, double cost, int basicNeedsDays,
                                  boolean colonistsMet, boolean moraleMet, boolean basicNeedsMet, boolean costMet) {

        @JsonProperty
        public boolean ready() {
            return colonistsMet && moraleMet && basicNeedsMet && costMet;
        }
    }
}
