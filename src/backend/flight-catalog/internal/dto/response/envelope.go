package response

import (
	"time"

	"github.com/gin-gonic/gin"
)

// Envelope is the standard REST response wrapper used across all endpoints.
type Envelope struct {
	Success   bool      `json:"success"`
	Message   string    `json:"message"`
	Data      any       `json:"data"`
	Error     *ErrBody  `json:"error"`
	Timestamp time.Time `json:"timestamp"`
	RequestID string    `json:"requestId"`
}

// ErrBody contains a machine-readable error code and optional field details.
type ErrBody struct {
	Code    string      `json:"code"`
	Details []ErrDetail `json:"details"`
}

// ErrDetail identifies which field caused a validation or business error.
type ErrDetail struct {
	Field string `json:"field"`
	Issue string `json:"issue"`
}

// PagedData wraps paginated list responses.
type PagedData struct {
	Items      any `json:"items"`
	Page       int `json:"page"`
	PageSize   int `json:"pageSize"`
	TotalItems int `json:"totalItems"`
	TotalPages int `json:"totalPages"`
}

// OK writes a 200/201 success envelope.
func OK(c *gin.Context, status int, message string, data any) {
	c.JSON(status, Envelope{
		Success:   true,
		Message:   message,
		Data:      data,
		Error:     nil,
		Timestamp: time.Now().UTC(),
		RequestID: requestID(c),
	})
}

// Fail writes an error envelope with the given HTTP status.
func Fail(c *gin.Context, status int, message, code string, details []ErrDetail) {
	if details == nil {
		details = make([]ErrDetail, 0)
	}
	c.JSON(status, Envelope{
		Success: false,
		Message: message,
		Data:    nil,
		Error: &ErrBody{
			Code:    code,
			Details: details,
		},
		Timestamp: time.Now().UTC(),
		RequestID: requestID(c),
	})
}

func requestID(c *gin.Context) string {
	if val, exists := c.Get("requestId"); exists {
		if s, ok := val.(string); ok && s != "" {
			return s
		}
	}
	if id := c.GetHeader("X-Request-Id"); id != "" {
		return id
	}
	return ""
}
