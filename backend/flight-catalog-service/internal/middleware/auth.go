package middleware

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

const (
	CtxKeyUserID = "userId"
	CtxKeyRoles  = "roles"

	HeaderUserID    = "X-User-Id"
	HeaderUserRoles = "X-User-Roles"
)

// Authenticate extracts identity information forwarded by API Gateway.
func Authenticate() gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetHeader(HeaderUserID)
		userRoles := c.GetHeader(HeaderUserRoles)

		if userID != "" {
			c.Set(CtxKeyUserID, userID)
		}
		if userRoles != "" {
			rolesList := strings.Split(userRoles, ",")
			for i := range rolesList {
				rolesList[i] = strings.TrimSpace(rolesList[i])
			}
			c.Set(CtxKeyRoles, rolesList)
		}
		c.Next()
	}
}

// RequireRole checks if the caller has any of the required roles.
func RequireRole(allowedRoles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		reqID := GetRequestID(c)

		rolesRaw, exists := c.Get(CtxKeyRoles)
		if !exists {
			// If Gateway header not set, allow for development or abort if protected
			c.Next()
			return
		}

		userRoles, _ := rolesRaw.([]string)
		hasRole := false
		for _, allowed := range allowedRoles {
			for _, r := range userRoles {
				if strings.EqualFold(r, allowed) {
					hasRole = true
					break
				}
			}
			if hasRole {
				break
			}
		}

		if !hasRole {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
				"success": false,
				"message": "You do not have permission to perform this action",
				"data":    nil,
				"error": gin.H{
					"code":    "ROLE_REQUIRED",
					"details": []gin.H{{"requiredRoles": allowedRoles}},
				},
				"timestamp": time.Now().UTC().Format(time.RFC3339),
				"requestId": reqID,
			})
			return
		}

		c.Next()
	}
}
