package com.aerosoa.booking.service;

import org.redisson.api.RScript;
import org.redisson.api.RedissonClient;
import org.redisson.client.codec.StringCodec;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Value;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

@Component
public class SeatLockManager {
    private static final String LOCK_KEY_PREFIX = "lock:seat:";
    private static final String OWNER_KEY_PREFIX = "lock:owner:";

    private static final String ACQUIRE_SCRIPT = """
            for i = 1, #KEYS do
                if redis.call('exists', KEYS[i]) == 1 then return 0 end
            end
            for i = 1, #KEYS do
                redis.call('psetex', KEYS[i], ARGV[2], ARGV[1])
            end
            return 1
            """;

    private static final String RELEASE_SCRIPT = """
            local released = 0
            for i = 1, #KEYS do
                if redis.call('get', KEYS[i]) == ARGV[1] then
                    redis.call('del', KEYS[i])
                    released = released + 1
                end
            end
            return released
            """;

    private final RedissonClient redissonClient;
    private final Duration lockTtl;

    public SeatLockManager(RedissonClient redissonClient,
                           @Value("${booking.seat-lock.ttl-seconds:300}") long ttlSeconds) {
        if (ttlSeconds <= 0) throw new IllegalArgumentException("Seat lock TTL must be positive");
        this.redissonClient = redissonClient;
        this.lockTtl = Duration.ofSeconds(ttlSeconds);
    }

    public Duration getLockTtl() {
        return lockTtl;
    }

    public LockHandle tryAcquire(UUID flightId, List<String> seatNumbers) {
        return tryAcquire(flightId, seatNumbers, null);
    }

    public LockHandle tryAcquire(UUID flightId, List<String> seatNumbers, UUID userId) {
        UUID ownerToken = UUID.randomUUID();
        List<Object> keys = seatNumbers.stream()
            .map(seatNumber -> (Object) (LOCK_KEY_PREFIX + flightId + ":" + seatNumber))
                .toList();
        Long acquired = redissonClient.getScript(org.redisson.client.codec.StringCodec.INSTANCE).eval(
                RScript.Mode.READ_WRITE,
                ACQUIRE_SCRIPT,
                RScript.ReturnType.INTEGER,
                keys,
                ownerToken.toString(),
                String.valueOf(lockTtl.toMillis()));
        if (acquired == null || acquired != 1L) {
            return null;
        }
        LockHandle handle = new LockHandle(ownerToken, keys);
        try {
            if (userId != null) {
                redissonClient.<String>getBucket(ownerKey(ownerToken), StringCodec.INSTANCE)
                        .set(userId.toString(), lockTtl);
            }
        } catch (RuntimeException exception) {
            try {
                release(handle);
            } catch (RuntimeException releaseFailure) {
                exception.addSuppressed(releaseFailure);
            }
            throw exception;
        }
        return handle;
    }

    public boolean isOwnedBy(UUID lockId, UUID userId) {
        if (lockId == null || userId == null) {
            return false;
        }
        String owner = redissonClient.<String>getBucket(ownerKey(lockId), StringCodec.INSTANCE).get();
        return userId.toString().equals(owner);
    }

    public void release(LockHandle lock) {
        if (lock == null) {
            return;
        }
        redissonClient.getScript(org.redisson.client.codec.StringCodec.INSTANCE).eval(
                RScript.Mode.READ_WRITE,
                RELEASE_SCRIPT,
                RScript.ReturnType.INTEGER,
                lock.keys(),
                lock.ownerToken().toString());
        redissonClient.getBucket(ownerKey(lock.ownerToken()), StringCodec.INSTANCE).delete();
    }

    public LockHandle handle(UUID flightId, List<String> seatNumbers, UUID ownerToken) {
        List<Object> keys = seatNumbers.stream()
                .map(seatNumber -> (Object) key(flightId, seatNumber))
                .toList();
        return new LockHandle(ownerToken, keys);
    }

    private String key(UUID flightId, String seatNumber) {
        return LOCK_KEY_PREFIX + flightId + ":" + seatNumber;
    }

    private String ownerKey(UUID lockId) {
        return OWNER_KEY_PREFIX + lockId;
    }

    public record LockHandle(UUID ownerToken, List<Object> keys) {
    }
}
