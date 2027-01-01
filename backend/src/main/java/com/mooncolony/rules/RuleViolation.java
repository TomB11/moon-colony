package com.mooncolony.rules;

/** The player asked for something the rules do not allow. */
public class RuleViolation extends RuntimeException {

    public enum Code {
        UNKNOWN_BUILDING, BUILDING_LOCKED, OUTSIDE_DOME, PLOT_TAKEN, PLOT_EMPTY, NOT_ENOUGH_MONEY, CITY_HALL_FIXED,
        TOP_LEVEL, TOO_CLOSE, REQUIRES_BUILDING, UPGRADE_CONDITIONS, EXPANSION_NOT_READY
    }

    private final Code code;

    public RuleViolation(Code code) {
        super(code.name());
        this.code = code;
    }

    public Code code() {
        return code;
    }
}
