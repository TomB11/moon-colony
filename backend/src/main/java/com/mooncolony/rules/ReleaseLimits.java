package com.mooncolony.rules;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Which part of the full balance the current version of the game offers. */
@ConfigurationProperties("moon.release")
public record ReleaseLimits(int maxGrid, int maxBuildingUnlock) {

    public static final ReleaseLimits NONE = new ReleaseLimits(Integer.MAX_VALUE, Integer.MAX_VALUE);
}
