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
	HeaderUserRole  = "X-User-Role"
)

// Authenticate extracts identity information forwarded by API Gateway.
func Authenticate() gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetHeader(HeaderUserID)
		userRoles := c.GetHeader(HeaderUserRoles)
		if userRoles == "" {
			userRoles = c.GetHeader(HeaderUserRole)
		}

		if userID != "" {
			c.Set(CtxKeyUserID, userID)
		}
		if userRoles != "" {
			parts := strings.Split(userRoles, ",")
			var rolesList []string
			for _, p := range parts {
				trimmed := strings.TrimSpace(p)
				if trimmed != "" {
					rolesList = append(rolesList, trimmed)
				}
			}
			if len(rolesList) > 0 {
				c.Set(CtxKeyRoles, rolesList)
			}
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
			userRoles := c.GetHeader(HeaderUserRoles)
			if userRoles == "" {
				userRoles = c.GetHeader(HeaderUserRole)
			}
			if userRoles != "" {
				parts := strings.Split(userRoles, ",")
				var rolesList []string
				for _, p := range parts {
					trimmed := strings.TrimSpace(p)
					if trimmed != "" {
						rolesList = append(rolesList, trimmed)
					}
				}
				if len(rolesList) > 0 {
					c.Set(CtxKeyRoles, rolesList)
					rolesRaw = rolesList
					exists = true
				}
			}
		}

		if !exists {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"success": false,
				"message": "Authentication required to access this resource",
				"data":    nil,
				"error": gin.H{
					"code": "AUTHENTICATION_REQUIRED",
					"details": []gin.H{
						{
							"field": "headers",
							"issue": "Missing authentication credentials (X-User-Roles or X-User-Role header)",
						},
					},
				},
				"timestamp": time.Now().UTC().Format(time.RFC3339),
				"requestId": reqID,
			})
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
					"code": "ROLE_REQUIRED",
					"details": []gin.H{
						{
							"field": "roles",
							"issue": "Insufficient privileges, required role: " + strings.Join(allowedRoles, ", "),
						},
					},
				},
				"timestamp": time.Now().UTC().Format(time.RFC3339),
				"requestId": reqID,
			})
			return
		}

		c.Next()
	}
}
