package health

import (
	"context"
	"net/http"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/config"
	"github.com/aero-soa/flight-catalog-service/internal/dto/response"
	"github.com/aero-soa/flight-catalog-service/internal/events/consumer"
	"github.com/aero-soa/flight-catalog-service/internal/events/publisher"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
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

func resolveRequestID(c *gin.Context) string {
	if val, exists := c.Get("requestId"); exists {
		if s, ok := val.(string); ok && s != "" {
			return s
		}
	}
	if id := c.GetHeader("X-Request-Id"); id != "" {
		return id
	}
	return uuid.New().String()
}

// Liveness godoc: GET /healthz
func (ctrl *Controller) Liveness(c *gin.Context) {
	c.JSON(http.StatusOK, response.Envelope{
		Success:   true,
		Message:   "Flight Catalog Service is healthy",
		Data:      gin.H{"status": "UP"},
		Error:     nil,
		Timestamp: time.Now().UTC(),
		RequestID: resolveRequestID(c),
	})
}

// Readiness godoc: GET /readyz or GET /health
func (ctrl *Controller) Readiness(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
	defer cancel()

	status := "UP"
	checks := gin.H{}

	// 1. Verify PostgreSQL Database connection
	if config.DB != nil {
		sqlDB, err := config.DB.WithContext(ctx).DB()
		if err != nil || sqlDB.PingContext(ctx) != nil {
			status = "DOWN"
			checks["database"] = "DOWN"
		} else {
			checks["database"] = "UP"
		}
	} else {
		status = "DOWN"
		checks["database"] = "NOT_INITIALIZED"
	}

	// 2. [FLT-S5-006] Verify RabbitMQ Publisher connection
	if ctrl.publisher != nil && !ctrl.publisher.IsReady() {
		status = "DOWN"
		checks["rabbitmq_publisher"] = "DOWN"
	} else {
		checks["rabbitmq_publisher"] = "UP"
	}

	// 3. [FLT-S5-006] Verify RabbitMQ Consumer connection
	if ctrl.consumer != nil && !ctrl.consumer.IsReady() {
		status = "DOWN"
		checks["rabbitmq_consumer"] = "DOWN"
	} else if ctrl.consumer != nil {
		checks["rabbitmq_consumer"] = "UP"
	}

	reqID := resolveRequestID(c)
	if status == "DOWN" {
		c.JSON(http.StatusServiceUnavailable, response.Envelope{
			Success: false,
			Message: "Flight Catalog Service is unavailable",
			Data: gin.H{
				"status": "DOWN",
				"checks": checks,
			},
			Error: &response.ErrBody{
				Code:    "SERVICE_UNAVAILABLE",
				Details: make([]response.ErrDetail, 0),
			},
			Timestamp: time.Now().UTC(),
			RequestID: reqID,
		})
		return
	}

	c.JSON(http.StatusOK, response.Envelope{
		Success: true,
		Message: "Flight Catalog Service is ready",
		Data: gin.H{
			"status": "UP",
			"checks": checks,
		},
		Error:     nil,
		Timestamp: time.Now().UTC(),
		RequestID: reqID,
	})
}
