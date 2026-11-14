package com.aerosoa.booking.config;

import org.redisson.Redisson;
import org.redisson.api.RedissonClient;
import org.redisson.config.Config;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.boot.autoconfigure.data.redis.RedisProperties;
import java.time.Duration;

@Configuration
public class RedissonConfig {
    @Bean(destroyMethod = "shutdown")
    RedissonClient redissonClient(
            RedisProperties redis,
            @Value("${booking.redis.pool-size:16}") int poolSize,
            @Value("${booking.redis.minimum-idle:2}") int minimumIdle) {
        Config config = new Config();
        config.setThreads(2).setNettyThreads(4);
        config.useSingleServer()
                .setAddress((redis.getSsl().isEnabled() ? "rediss://" : "redis://") + redis.getHost() + ":" + redis.getPort())
                .setUsername(redis.getUsername()).setPassword(redis.getPassword())
                .setDatabase(redis.getDatabase())
                .setConnectTimeout(milliseconds(redis.getConnectTimeout()))
                .setTimeout(milliseconds(redis.getTimeout()))
                // Do not automatically replay an acquisition whose result may be unknown.
                .setRetryAttempts(0)
                .setConnectionPoolSize(poolSize).setConnectionMinimumIdleSize(minimumIdle);
        return Redisson.create(config);
    }

    private int milliseconds(Duration duration) {
        return Math.toIntExact((duration == null ? Duration.ofSeconds(2) : duration).toMillis());
    }
}
