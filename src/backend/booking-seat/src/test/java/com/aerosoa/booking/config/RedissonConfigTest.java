package com.aerosoa.booking.config;

import org.junit.jupiter.api.Test;
import org.redisson.Redisson;
import org.redisson.api.RedissonClient;
import org.redisson.config.Config;
import org.springframework.boot.autoconfigure.data.redis.RedisProperties;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class RedissonConfigTest {
    @Test
    void usesBootCredentialsTlsAndTimeoutsForActualLockClient() {
        RedisProperties properties = new RedisProperties();
        properties.setHost("redis.test");
        properties.setPort(6380);
        properties.setUsername("booking");
        properties.setPassword("test-only");
        properties.setDatabase(2);
        properties.getSsl().setEnabled(true);
        properties.setConnectTimeout(Duration.ofMillis(1200));
        properties.setTimeout(Duration.ofMillis(1800));
        AtomicReference<Config> captured = new AtomicReference<>();
        try (var redisson = mockStatic(Redisson.class)) {
            redisson.when(() -> Redisson.create(any(Config.class))).thenAnswer(call -> {
                captured.set(call.getArgument(0));
                return mock(RedissonClient.class);
            });
            new RedissonConfig().redissonClient(properties, 12, 2);
        }
        var server = captured.get().useSingleServer();
        assertThat(server.getAddress()).isEqualTo("rediss://redis.test:6380");
        assertThat(server.getUsername()).isEqualTo("booking");
        assertThat(server.getPassword()).isEqualTo("test-only");
        assertThat(server.getDatabase()).isEqualTo(2);
        assertThat(server.getConnectTimeout()).isEqualTo(1200);
        assertThat(server.getTimeout()).isEqualTo(1800);
        assertThat(server.getConnectionPoolSize()).isEqualTo(12);
        assertThat(server.getConnectionMinimumIdleSize()).isEqualTo(2);
        assertThat(server.getRetryAttempts()).isZero();
    }
}
