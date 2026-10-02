package config

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/joho/godotenv"
	"github.com/redis/go-redis/v9"
)

// RedisClient is the shared Redis client instance.
var RedisClient *redis.Client

// InitRedis initializes and verifies connection to Redis.
func InitRedis() (*redis.Client, error) {
	_ = godotenv.Load(".env", "../.env", "../../.env", "../../../.env")

	host := getEnv("REDIS_HOST", "localhost")
	port := getEnv("REDIS_PORT", "6379")
	password := getEnv("REDIS_PASSWORD", "")

	client := redis.NewClient(&redis.Options{
		Addr:         fmt.Sprintf("%s:%s", host, port),
		Password:     password,
		DB:           0,
		DialTimeout:  2 * time.Second,
		ReadTimeout:  2 * time.Second,
		WriteTimeout: 2 * time.Second,
		PoolSize:     20,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	if err := client.Ping(ctx).Err(); err != nil {
		log.Printf("[WARN] Redis ping failed (%s:%s): %v. Service will continue with fallback.", host, port, err)
		RedisClient = client
		return client, err
	}

	log.Printf("[INFO] Connected to Redis at %s:%s", host, port)
	RedisClient = client
	return client, nil
}
