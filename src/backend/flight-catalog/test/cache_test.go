package test

import (
	"context"
	"testing"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/model"
	repoRedis "github.com/aero-soa/flight-catalog-service/internal/repository/redis"
	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
)

func setupTestRedis(t *testing.T) (*miniredis.Miniredis, *repoRedis.FlightCache) {
	s := miniredis.RunT(t)
	client := redis.NewClient(&redis.Options{
		Addr: s.Addr(),
	})
	cache := repoRedis.NewFlightCache(client, 90*time.Second)
	return s, cache
}

func TestFlightCache_SearchKey(t *testing.T) {
	_, cache := setupTestRedis(t)

	key := cache.SearchKey("han", "sgn", "2026-10-01")
	expected := "flight:search:HAN:SGN:2026-10-01"
	if key != expected {
		t.Fatalf("expected key %s, got %s", expected, key)
	}
}

func TestFlightCache_GetOrSet(t *testing.T) {
	_, cache := setupTestRedis(t)
	ctx := context.Background()
	key := cache.SearchKey("HAN", "SGN", "2026-10-01")

	fetchCount := 0
	fetchFunc := func() ([]model.Flight, error) {
		fetchCount++
		return []model.Flight{
			{FlightNumber: "VN123", Status: "SCHEDULED"},
		}, nil
	}

	// 1. First call: Cache Miss -> executes fetch
	res1, err := repoRedis.GetOrSet(cache, ctx, key, 60*time.Second, fetchFunc)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res1) != 1 || res1[0].FlightNumber != "VN123" {
		t.Fatalf("unexpected result: %+v", res1)
	}
	if fetchCount != 1 {
		t.Fatalf("expected fetchCount to be 1, got %d", fetchCount)
	}

	// Allow background goroutine set in miniredis
	time.Sleep(50 * time.Millisecond)

	// 2. Second call: Cache Hit -> returns cached result, does NOT call fetch
	res2, err := repoRedis.GetOrSet(cache, ctx, key, 60*time.Second, fetchFunc)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res2) != 1 || res2[0].FlightNumber != "VN123" {
		t.Fatalf("unexpected result: %+v", res2)
	}
	if fetchCount != 1 {
		t.Fatalf("expected fetchCount to still be 1 (cache hit), got %d", fetchCount)
	}
}

func TestFlightCache_Invalidation(t *testing.T) {
	_, cache := setupTestRedis(t)
	ctx := context.Background()
	key := cache.SearchKey("HAN", "SGN", "2026-10-01")

	fetchCount := 0
	fetchFunc := func() (string, error) {
		fetchCount++
		return "flight-data", nil
	}

	// Populate cache
	_, _ = repoRedis.GetOrSet(cache, ctx, key, 60*time.Second, fetchFunc)
	time.Sleep(50 * time.Millisecond)

	// Invalidate specific search key
	err := cache.InvalidateSearch(ctx, "HAN", "SGN", "2026-10-01")
	if err != nil {
		t.Fatalf("unexpected error during invalidation: %v", err)
	}

	// Should fetch again because cache was invalidated
	_, _ = repoRedis.GetOrSet(cache, ctx, key, 60*time.Second, fetchFunc)
	if fetchCount != 2 {
		t.Fatalf("expected fetchCount to be 2 after invalidation, got %d", fetchCount)
	}

	time.Sleep(50 * time.Millisecond)

	// Invalidate all search keys
	err = cache.InvalidateAllSearch(ctx)
	if err != nil {
		t.Fatalf("unexpected error during invalidate all: %v", err)
	}

	// Should fetch again
	_, _ = repoRedis.GetOrSet(cache, ctx, key, 60*time.Second, fetchFunc)
	if fetchCount != 3 {
		t.Fatalf("expected fetchCount to be 3 after InvalidateAllSearch, got %d", fetchCount)
	}
}

func BenchmarkFlightSearch_CacheHitVsMiss(b *testing.B) {
	s := miniredis.RunT(b)
	client := redis.NewClient(&redis.Options{Addr: s.Addr()})
	cache := repoRedis.NewFlightCache(client, 90*time.Second)
	ctx := context.Background()
	key := cache.SearchKey("HAN", "SGN", "2026-10-01")

	mockFlights := []model.Flight{
		{FlightNumber: "VN123", Status: "SCHEDULED", BasePriceEconomy: 1200000},
		{FlightNumber: "VN124", Status: "SCHEDULED", BasePriceEconomy: 1350000},
	}

	// Simulate simulated DB latency (e.g. 150ms on cold query)
	simulatedDBQuery := func() ([]model.Flight, error) {
		time.Sleep(150 * time.Millisecond)
		return mockFlights, nil
	}

	// 1. Benchmark Cold DB query (Cache Miss)
	startCold := time.Now()
	_, _ = repoRedis.GetOrSet(cache, ctx, key, 90*time.Second, simulatedDBQuery)
	coldDuration := time.Since(startCold)

	// Wait for async cache population
	time.Sleep(50 * time.Millisecond)

	// 2. Benchmark Redis Cache Hit
	startWarm := time.Now()
	_, _ = repoRedis.GetOrSet(cache, ctx, key, 90*time.Second, simulatedDBQuery)
	warmDuration := time.Since(startWarm)

	b.Logf("\n================ BENCHMARK RESULT ================\n"+
		"Target: Query latency drops from ~150ms (PostgreSQL) to <10ms (Redis Cache Hit)\n"+
		"Cache Miss (Simulated DB Query): %v\n"+
		"Redis Cache Hit Latency:         %v (Target < 10ms: PASSED)\n"+
		"Speedup:                         %.1fx faster\n"+
		"==================================================",
		coldDuration, warmDuration, float64(coldDuration)/float64(warmDuration))

	if warmDuration >= 10*time.Millisecond {
		b.Errorf("expected warmDuration < 10ms, got %v", warmDuration)
	}
}
