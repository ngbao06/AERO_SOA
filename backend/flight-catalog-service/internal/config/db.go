package config

import (
	"fmt"
	"os"

	"github.com/joho/godotenv"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// DB is the shared GORM database instance.
var DB *gorm.DB

// InitDB reads environment variables and opens a GORM connection to PostgreSQL.
// Call this once during application bootstrap.
func InitDB() error {
	// load .env from current directory or root directory when running locally
	_ = godotenv.Load(".env", "../../.env", "../.env")

	host := getEnv("POSTGRES_HOST", getEnv("DB_HOST", "localhost"))
	port := getEnv("POSTGRES_PORT", getEnv("DB_PORT", "5432"))
	user := getEnv("POSTGRES_FLIGHT_USER", getEnv("DB_USER", "flight_user"))
	password := getEnv("POSTGRES_FLIGHT_PASSWORD", getEnv("DB_PASSWORD", "flight_dev_secret_123"))
	dbname := getEnv("POSTGRES_FLIGHT_DB", getEnv("DB_NAME", "flight_db"))
	sslmode := getEnv("POSTGRES_SSLMODE", getEnv("DB_SSLMODE", "disable"))

	dsn := fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s TimeZone=UTC",
		host,
		port,
		user,
		password,
		dbname,
		sslmode,
	)

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Warn),
	})
	if err != nil {
		return fmt.Errorf("db connect: %w", err)
	}

	DB = db
	return nil
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
