package middleware

import (
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

const HeaderRequestID = "X-Request-Id"
const CtxKeyRequestID = "requestId"

// RequestID assigns or preserves an X-Request-Id header.
func RequestID() gin.HandlerFunc {
	return func(c *gin.Context) {
		reqID := c.GetHeader(HeaderRequestID)
		if reqID == "" {
			reqID = uuid.New().String()
		}
		c.Set(CtxKeyRequestID, reqID)
		c.Header(HeaderRequestID, reqID)
		c.Next()
	}
}

// GetRequestID gets the request ID from context.
func GetRequestID(c *gin.Context) string {
	if val, exists := c.Get(CtxKeyRequestID); exists {
		if s, ok := val.(string); ok && s != "" {
			return s
		}
	}
	return uuid.New().String()
}
