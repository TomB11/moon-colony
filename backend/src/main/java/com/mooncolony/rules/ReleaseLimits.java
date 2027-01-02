package com.mooncolony.rules;

import java.util.Set;

import com.mooncolony.rules.Balance.BuildingType;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Which part of the full balance the current version of the game offers. {@code extraBuildings} are offered although
 * they unlock later than {@code maxBuildingUnlock}.
 */
@ConfigurationProperties("moon.release")
public record ReleaseLimits(int maxGrid, int maxBuildingUnlock, Set<String> extraBuildings) {

    public static final ReleaseLimits NONE = new ReleaseLimits(Integer.MAX_VALUE, Integer.MAX_VALUE, Set.of());

    public boolean offers(BuildingType type) {
        return type.unlock() <= maxBuildingUnlock || extraBuildings.contains(type.id());
    }
}
