package router

import (
	airportCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airport"
	airlineCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airline"
	planeCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/plane"
	"github.com/gin-gonic/gin"
)

// Setup registers all routes on the provided Gin engine.
func Setup(
	r *gin.Engine,
	airports *airportCtrl.Controller,
	airlines *airlineCtrl.Controller,
	planes *planeCtrl.Controller,
) {
	api := r.Group("/api/v1")

	// Airports
	ap := api.Group("/airports")
	{
		ap.GET("", airports.List)
		ap.POST("", airports.Create)
		ap.GET("/:id", airports.GetByID)
		ap.PATCH("/:id", airports.Update)
		ap.PATCH("/:id/status", airports.UpdateStatus)
		ap.DELETE("/:id", airports.Delete)
	}

	// Airlines
	al := api.Group("/airlines")
	{
		al.GET("", airlines.List)
		al.POST("", airlines.Create)
		al.GET("/:id", airlines.GetByID)
		al.PATCH("/:id", airlines.Update)
		al.PATCH("/:id/status", airlines.UpdateStatus)
		al.DELETE("/:id", airlines.Delete)
	}

	// Planes
	pl := api.Group("/planes")
	{
		pl.GET("", planes.List)
		pl.POST("", planes.Create)
		pl.GET("/:id", planes.GetByID)
		pl.PATCH("/:id", planes.Update)
		pl.PATCH("/:id/status", planes.UpdateStatus)
		pl.DELETE("/:id", planes.Delete)
	}
}
