package com.mooncolony.rules;

/**
 * What one change does to the colony each day. The first five figures are the whole change; the rest say which part of
 * it comes from the surroundings and from the needs of the colonists.
 */
public record Effect(
        double income,
        double housing,
        double electricity,
        double water,
        double morale,
        double homesNearTown,
        double homesNearIndustry,
        double industryTogether,
        double dustOnSolar,
        double needs) {

    Effect minus(Effect o) {
        return new Effect(income - o.income, housing - o.housing, electricity - o.electricity, water - o.water,
                morale - o.morale, homesNearTown - o.homesNearTown, homesNearIndustry - o.homesNearIndustry,
                industryTogether - o.industryTogether, dustOnSolar - o.dustOnSolar, needs - o.needs);
    }
}
