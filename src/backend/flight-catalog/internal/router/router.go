package router

import (
	"net/http"

	airlineCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airline"
	airportCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airport"
	flightCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/flight"
	healthCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/health"
	planeCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/plane"
	"github.com/aero-soa/flight-catalog-service/internal/dto/response"
	"github.com/aero-soa/flight-catalog-service/internal/middleware"
	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

// Setup registers all routes on the provided Gin engine.
func Setup(
	r *gin.Engine,
	airports *airportCtrl.Controller,
	airlines *airlineCtrl.Controller,
	planes *planeCtrl.Controller,
	flights *flightCtrl.Controller,
	health *healthCtrl.Controller,
) {
	// Request tracing, metrics & panic recovery apply to all routes including health probes
	r.Use(middleware.RequestID())
	r.Use(middleware.RecoveryMiddleware())
	r.Use(middleware.PrometheusHTTP())

	// [FLT-S5-006] Health, readiness & Prometheus metrics endpoints (unauthenticated)
	r.GET("/metrics", gin.WrapH(promhttp.Handler()))
	if health != nil {
		r.GET("/healthz", health.Liveness)
		r.GET("/readyz", health.Readiness)
		r.GET("/health", health.Readiness)
	}

	// Auth middleware for business APIs
	r.Use(middleware.Authenticate())

	// Standardized JSON error envelopes for unmatched routes/methods (APIs.md Section 2)
	r.NoRoute(func(c *gin.Context) {
		response.Fail(c, http.StatusNotFound, "Requested endpoint not found", "RESOURCE_NOT_FOUND", nil)
	})
	r.NoMethod(func(c *gin.Context) {
		response.Fail(c, http.StatusMethodNotAllowed, "HTTP method not allowed for this endpoint", "VALIDATION_ERROR", nil)
	})

	api := r.Group("/api/v1")

	// ==========================================
	// AIRPORTS (public list; detail, mutations, and status are Admin only)
	// ==========================================
	api.GET("/airports", airports.List)

	apAdmin := api.Group("/airports", middleware.RequireRole("ADMIN"))
	{
		apAdmin.POST("", airports.Create)
		apAdmin.GET("/:id", airports.GetByID)
		apAdmin.PATCH("/:id", airports.Update)
		apAdmin.PATCH("/:id/status", airports.UpdateStatus)
		apAdmin.DELETE("/:id", airports.Delete)
	}

	// ==========================================
	// AIRLINES (CRUD & Status - Admin Only)
	// ==========================================
	al := api.Group("/airlines", middleware.RequireRole("ADMIN"))
	{
		al.GET("", airlines.List)
		al.POST("", airlines.Create)
		al.GET("/:id", airlines.GetByID)
		al.PATCH("/:id", airlines.Update)
		al.PATCH("/:id/status", airlines.UpdateStatus)
		al.DELETE("/:id", airlines.Delete)
	}

	// ==========================================
	// PLANES (CRUD & Status - Admin Only)
	// ==========================================
	pl := api.Group("/planes", middleware.RequireRole("ADMIN"))
	{
		pl.GET("", planes.List)
		pl.POST("", planes.Create)
		pl.GET("/:id", planes.GetByID)
		pl.PATCH("/:id", planes.Update)
		pl.PATCH("/:id/status", planes.UpdateStatus)
		pl.DELETE("/:id", planes.Delete)
	}

	// ==========================================
	// FLIGHTS (Search, CRUD & Operational Status)
	// ==========================================

	// Public routes (APIs.md Section 4.1)
	fl := api.Group("/flights")
	{
		fl.GET("/search", flights.Search)
		fl.GET("/:id", flights.GetByID)
		fl.GET("/:id/availability", flights.GetAvailability)
	}

	// Admin management routes (APIs.md Section 4.2.4)
	flAdmin := api.Group("/flights", middleware.RequireRole("ADMIN"))
	{
		flAdmin.GET("", flights.List)
		flAdmin.POST("", flights.Create)
		flAdmin.PATCH("/:id", flights.Update)
		flAdmin.PUT("/:id", flights.Update)
		flAdmin.PATCH("/:id/status", flights.UpdateStatus)
		flAdmin.DELETE("/:id", flights.Delete)
	}

}
