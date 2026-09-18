package main

import (
	"log"
	"os"

	airportCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airport"
	airlineCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airline"
	planeCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/plane"
	"github.com/aero-soa/flight-catalog-service/internal/config"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
	"github.com/aero-soa/flight-catalog-service/internal/router"
	airportSvc "github.com/aero-soa/flight-catalog-service/internal/service/airport"
	airlineSvc "github.com/aero-soa/flight-catalog-service/internal/service/airline"
	planeSvc "github.com/aero-soa/flight-catalog-service/internal/service/plane"
	"github.com/gin-gonic/gin"
)

func main() {
	if err := config.InitDB(); err != nil {
		log.Fatalf("database init failed: %v", err)
	}

	db := config.DB

	// repositories
	airportRepo := postgres.NewAirportRepo(db)
	airlineRepo := postgres.NewAirlineRepo(db)
	planeRepo := postgres.NewPlaneRepo(db)

	// services
	airports := airportSvc.NewService(airportRepo)
	airlines := airlineSvc.NewService(airlineRepo)
	planes := planeSvc.NewService(planeRepo, airlineRepo)

	// controllers
	airportC := airportCtrl.NewController(airports)
	airlineC := airlineCtrl.NewController(airlines)
	planeC := planeCtrl.NewController(planes)

	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())

	router.Setup(r, airportC, airlineC, planeC)

	port := os.Getenv("FLIGHT_PORT")
	if port == "" {
		port = os.Getenv("PORT")
	}
	if port == "" {
		port = "8080"
	}
	log.Printf("flight-catalog-service listening on :%s", port)
	if err := r.Run(":" + port); err != nil {
		log.Fatalf("server error: %v", err)
	}
}
