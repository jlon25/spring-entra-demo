package io.github.jlon25.springentrademo.venue;

import java.time.Clock;
import java.time.ZoneId;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

@Configuration(proxyBeanMethods = false)
@Profile("postgres")
public class HearingVenueTimeConfiguration {
    @Bean
    @ConditionalOnMissingBean(Clock.class)
    Clock hearingVenueClock() {
        return Clock.system(ZoneId.of("Europe/Zurich"));
    }
}
