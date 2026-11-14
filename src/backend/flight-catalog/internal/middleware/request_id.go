package middleware

import (
	"regexp"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

const HeaderRequestID = "X-Request-Id"
const CtxKeyRequestID = "requestId"

var hex32Pattern = regexp.MustCompile(`^[0-9a-fA-F]{32}$`)

func isValidRequestID(id string) bool {
	if id == "" {
		return false
	}
	if _, err := uuid.Parse(id); err == nil {
		return true
	}
	return hex32Pattern.MatchString(id)
}

// RequestID assigns or preserves a valid X-Request-Id header (UUID or 32-char hex).
func RequestID() gin.HandlerFunc {
	return func(c *gin.Context) {
		reqID := c.GetHeader(HeaderRequestID)
		if !isValidRequestID(reqID) {
			reqID = uuid.New().String()
		}
		c.Request.Header.Set(HeaderRequestID, reqID)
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
