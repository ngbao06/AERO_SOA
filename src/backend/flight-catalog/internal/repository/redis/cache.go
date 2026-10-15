package redis

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
)

// FlightCache handles caching logic for flight searches with TTL 60-120 seconds.
type FlightCache struct {
	client     *redis.Client
	defaultTTL time.Duration
}

// NewFlightCache creates a new FlightCache instance.
func NewFlightCache(client *redis.Client, defaultTTL time.Duration) *FlightCache {
	if defaultTTL <= 0 {
		defaultTTL = 90 * time.Second // within the required 60-120s range
	}
	return &FlightCache{
		client:     client,
		defaultTTL: defaultTTL,
	}
}

// GetOrSet generic method fetches from cache first; on miss, calls fetch() and caches the result.
func GetOrSet[T any](c *FlightCache, ctx context.Context, key string, ttl time.Duration, fetch func() (T, error)) (T, error) {
	var zero T
	if c == nil || c.client == nil {
		return fetch()
	}

	if ttl <= 0 {
		ttl = c.defaultTTL
	}

	// 1. Try reading from Redis cache
	cachedVal, err := c.client.Get(ctx, key).Result()
	if err == nil && cachedVal != "" {
		var result T
		if jsonErr := json.Unmarshal([]byte(cachedVal), &result); jsonErr == nil {
			return result, nil
		}
	}

	// 2. Cache miss or Redis error: fetch fresh data from database
	freshData, err := fetch()
	if err != nil {
		return zero, err
	}

	// 3. Serialize and save to Redis asynchronously or with short timeout so it does not block caller
	go func(data T) {
		bytes, encErr := json.Marshal(data)
		if encErr == nil {
			setCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			_ = c.client.Set(setCtx, key, bytes, ttl).Err()
		}
	}(freshData)

	return freshData, nil
}

// SearchKey constructs standard key: flight:search:{origin}:{dest}:{date}
func (c *FlightCache) SearchKey(origin, dest, date string) string {
	return fmt.Sprintf(
		"flight:search:%s:%s:%s",
		strings.ToUpper(strings.TrimSpace(origin)),
		strings.ToUpper(strings.TrimSpace(dest)),
		strings.TrimSpace(date),
	)
}

// InvalidateSearch deletes a specific search cache key.
func (c *FlightCache) InvalidateSearch(ctx context.Context, origin, dest, date string) error {
	if c == nil || c.client == nil {
		return nil
	}
	key := c.SearchKey(origin, dest, date)
	return c.client.Del(ctx, key).Err()
}

// InvalidateAllSearch clears all flight search caches matching flight:search:*.
func (c *FlightCache) InvalidateAllSearch(ctx context.Context) error {
	if c == nil || c.client == nil {
		return nil
	}

	iter := c.client.Scan(ctx, 0, "flight:search:*", 0).Iterator()
	var keys []string
	for iter.Next(ctx) {
		keys = append(keys, iter.Val())
	}
	if err := iter.Err(); err != nil {
		return err
	}

	if len(keys) > 0 {
		return c.client.Del(ctx, keys...).Err()
	}
	return nil
}
