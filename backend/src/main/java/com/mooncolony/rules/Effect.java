package com.mooncolony.rules;

/**
 * What one change does to the colony each day. The first five figures are the whole change; the rest say which part of
 * it comes from mines and their neighbours.
 */
public record Effect(
        double income,
        double housing,
        double electricity,
        double water,
        double morale,
        double industryTogether,
        double dustOnSolar) {

    Effect minus(Effect o) {
        return new Effect(income - o.income, housing - o.housing, electricity - o.electricity, water - o.water,
                morale - o.morale, industryTogether - o.industryTogether, dustOnSolar - o.dustOnSolar);
    }
}
