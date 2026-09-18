package router

import (
	airlineCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airline"
	airportCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airport"
	planeCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/plane"
	"github.com/gin-gonic/gin"

	// NOTE: [Tuần 3 - Token Security & Logic] Bỏ comment khi tích hợp middleware auth/request_id
	// "github.com/aero-soa/flight-catalog-service/internal/middleware"

	// NOTE: [Tuần 3 - Flight Domain] Bỏ comment khi tích hợp controller flight
	// flightCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/flight"
)

// Setup registers all routes on the provided Gin engine.
func Setup(
	r *gin.Engine,
	airports *airportCtrl.Controller,
	airlines *airlineCtrl.Controller,
	planes *planeCtrl.Controller,
	// NOTE: [Tuần 3 - Flight Domain] Bỏ comment khi tích hợp controller flight
	// flights *flightCtrl.Controller,
) {
	// NOTE: [Tuần 3 - Middleware]
	// r.Use(middleware.RequestID())
	// r.Use(middleware.RecoveryMiddleware())
	// r.Use(middleware.Authenticate())

	api := r.Group("/api/v1")

	// ==========================================
	// AIRPORTS (Tuần 2 - CRUD)
	// ==========================================
	ap := api.Group("/airports")
	{
		ap.GET("", airports.List)
		ap.POST("", airports.Create)
		ap.GET("/:id", airports.GetByID)
		ap.PATCH("/:id", airports.Update)
		ap.PATCH("/:id/status", airports.UpdateStatus)
		ap.DELETE("/:id", airports.Delete)
	}

	// ==========================================
	// AIRLINES (Tuần 2 - CRUD)
	// ==========================================
	al := api.Group("/airlines")
	{
		al.GET("", airlines.List)
		al.POST("", airlines.Create)
		al.GET("/:id", airlines.GetByID)
		al.PATCH("/:id", airlines.Update)
		al.PATCH("/:id/status", airlines.UpdateStatus)
		al.DELETE("/:id", airlines.Delete)
	}

	// ==========================================
	// PLANES (Tuần 2 - CRUD)
	// ==========================================
	pl := api.Group("/planes")
	{
		pl.GET("", planes.List)
		pl.POST("", planes.Create)
		pl.GET("/:id", planes.GetByID)
		pl.PATCH("/:id", planes.Update)
		pl.PATCH("/:id/status", planes.UpdateStatus)
		pl.DELETE("/:id", planes.Delete)
	}

	// ==========================================
	// NOTE: [Tuần 3 - Flight Domain] Bỏ comment khi đến tiến trình quản trị chuyến bay
	// ==========================================
	/*
		fl := api.Group("/flights")
		{
			fl.GET("/search", flights.Search)
			fl.GET("/:id", flights.GetByID)
			fl.GET("", flights.List)
			fl.POST("", flights.Create)
			fl.PATCH("/:id/status", flights.UpdateStatus)
			fl.DELETE("/:id", flights.Delete)
		}
	*/
}
