package com.mooncolony.colony;

import com.mooncolony.rules.Balance;
import com.mooncolony.rules.ColonyRules;
import com.mooncolony.rules.ReleaseLimits;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class GameConfiguration {

    @Bean
    Balance balance() {
        return Balance.load();
    }

    @Bean
    ColonyRules colonyRules(Balance balance, ReleaseLimits limits) {
        return new ColonyRules(balance, limits);
    }
}
