package router

import (
	airlineCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airline"
	airportCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airport"
	flightCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/flight"
	planeCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/plane"
	"github.com/aero-soa/flight-catalog-service/internal/middleware"
	"github.com/gin-gonic/gin"
)

// Setup registers all routes on the provided Gin engine.
func Setup(
	r *gin.Engine,
	airports *airportCtrl.Controller,
	airlines *airlineCtrl.Controller,
	planes *planeCtrl.Controller,
	flights *flightCtrl.Controller,
) {
	// Global middlewares
	r.Use(middleware.RequestID())
	r.Use(middleware.RecoveryMiddleware())
	r.Use(middleware.Authenticate())

	api := r.Group("/api/v1")

	// ==========================================
	// AIRPORTS (CRUD & Status)
	// ==========================================
	ap := api.Group("/airports")
	{
		ap.GET("", airports.List)
		ap.POST("", middleware.RequireRole("ADMIN"), airports.Create)
		ap.GET("/:id", airports.GetByID)
		ap.PATCH("/:id", middleware.RequireRole("ADMIN"), airports.Update)
		ap.PATCH("/:id/status", middleware.RequireRole("ADMIN"), airports.UpdateStatus)
		ap.DELETE("/:id", middleware.RequireRole("ADMIN"), airports.Delete)
	}

	// ==========================================
	// AIRLINES (CRUD & Status)
	// ==========================================
	al := api.Group("/airlines")
	{
		al.GET("", airlines.List)
		al.POST("", middleware.RequireRole("ADMIN"), airlines.Create)
		al.GET("/:id", airlines.GetByID)
		al.PATCH("/:id", middleware.RequireRole("ADMIN"), airlines.Update)
		al.PATCH("/:id/status", middleware.RequireRole("ADMIN"), airlines.UpdateStatus)
		al.DELETE("/:id", middleware.RequireRole("ADMIN"), airlines.Delete)
	}

	// ==========================================
	// PLANES (CRUD & Status)
	// ==========================================
	pl := api.Group("/planes")
	{
		pl.GET("", planes.List)
		pl.POST("", middleware.RequireRole("ADMIN"), planes.Create)
		pl.GET("/:id", planes.GetByID)
		pl.PATCH("/:id", middleware.RequireRole("ADMIN"), planes.Update)
		pl.PATCH("/:id/status", middleware.RequireRole("ADMIN"), planes.UpdateStatus)
		pl.DELETE("/:id", middleware.RequireRole("ADMIN"), planes.Delete)
	}

	// ==========================================
	// FLIGHTS (Search, CRUD & Operational Status)
	// ==========================================
	fl := api.Group("/flights")
	{
		// Public routes
		fl.GET("/search", flights.Search)
		fl.GET("", flights.List)
		fl.GET("/:id", flights.GetByID)

		// Admin management routes
		fl.POST("", middleware.RequireRole("ADMIN"), flights.Create)
		fl.PATCH("/:id", middleware.RequireRole("ADMIN"), flights.Update)
		fl.PUT("/:id", middleware.RequireRole("ADMIN"), flights.Update)
		fl.PATCH("/:id/status", middleware.RequireRole("ADMIN"), flights.UpdateStatus)
		fl.DELETE("/:id", middleware.RequireRole("ADMIN"), flights.Delete)
	}
}
