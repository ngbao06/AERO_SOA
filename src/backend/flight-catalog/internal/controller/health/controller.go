package health

import (
	"context"
	"net/http"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/config"
	"github.com/aero-soa/flight-catalog-service/internal/events/consumer"
	"github.com/aero-soa/flight-catalog-service/internal/events/publisher"
	"github.com/gin-gonic/gin"
)

// Controller handles health checks and readiness probes
type Controller struct {
	publisher publisher.Publisher
	consumer  consumer.Consumer
}

// NewController initializes a new health controller verifying both publisher and consumer readiness
func NewController(pub publisher.Publisher, cons ...consumer.Consumer) *Controller {
	ctrl := &Controller{publisher: pub}
	if len(cons) > 0 {
		ctrl.consumer = cons[0]
	}
	return ctrl
}

// Liveness godoc: GET /healthz
func (ctrl *Controller) Liveness(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"status": "UP"})
}

// Readiness godoc: GET /readyz or GET /health
func (ctrl *Controller) Readiness(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
	defer cancel()

	status := "UP"
	details := gin.H{}

	// 1. Verify PostgreSQL Database connection
	if config.DB != nil {
		sqlDB, err := config.DB.WithContext(ctx).DB()
		if err != nil || sqlDB.PingContext(ctx) != nil {
			status = "DOWN"
			details["database"] = "DOWN"
		} else {
			details["database"] = "UP"
		}
	} else {
		status = "DOWN"
		details["database"] = "NOT_INITIALIZED"
	}

	// 2. [FLT-S5-006] Verify RabbitMQ Publisher connection
	if ctrl.publisher != nil && !ctrl.publisher.IsReady() {
		status = "DOWN"
		details["rabbitmq_publisher"] = "DOWN"
	} else {
		details["rabbitmq_publisher"] = "UP"
	}

	// 3. [FLT-S5-006] Verify RabbitMQ Consumer connection
	if ctrl.consumer != nil && !ctrl.consumer.IsReady() {
		status = "DOWN"
		details["rabbitmq_consumer"] = "DOWN"
	} else if ctrl.consumer != nil {
		details["rabbitmq_consumer"] = "UP"
	}

	if status == "DOWN" {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"status":  "DOWN",
			"details": details,
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status":  "UP",
		"details": details,
	})
}
