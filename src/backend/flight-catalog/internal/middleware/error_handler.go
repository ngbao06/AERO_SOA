package middleware

import (
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

// RecoveryMiddleware handles panics and formats error envelopes without leaking internal details.
func RecoveryMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if r := recover(); r != nil {
				reqID := GetRequestID(c)
				log.Printf("[PANIC] %s %s: %v", c.Request.Method, c.Request.URL.Path, r)
				c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"message": "An unexpected internal error occurred",
					"data":    nil,
					"error": gin.H{
						"code":    "INTERNAL_ERROR",
						"details": []gin.H{},
					},
					"timestamp": time.Now().UTC().Format(time.RFC3339),
					"requestId": reqID,
				})
			}
		}()
		c.Next()
	}
}
