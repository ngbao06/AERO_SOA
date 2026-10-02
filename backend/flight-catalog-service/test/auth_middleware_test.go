package test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/aero-soa/flight-catalog-service/internal/middleware"
	"github.com/gin-gonic/gin"
)

type errorResponseEnvelope struct {
	Success   bool   `json:"success"`
	Message   string `json:"message"`
	Error     *struct {
		Code    string `json:"code"`
		Details []struct {
			Field string `json:"field"`
			Issue string `json:"issue"`
		} `json:"details"`
	} `json:"error"`
	RequestID string `json:"requestId"`
}

func setupAuthTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(middleware.RequestID())
	r.Use(middleware.Authenticate())

	// Public endpoint
	r.GET("/api/v1/public", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	// Protected admin endpoint
	r.GET("/api/v1/admin-only", middleware.RequireRole("ADMIN"), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "admin_granted"})
	})

	// Protected multi-role endpoint
	r.GET("/api/v1/agent-or-admin", middleware.RequireRole("ADMIN", "GATE_AGENT"), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "agent_or_admin_granted"})
	})

	return r
}

func TestAuthMiddleware_PublicEndpoint_AccessibleWithoutHeaders(t *testing.T) {
	r := setupAuthTestRouter()

	req, _ := http.NewRequest(http.MethodGet, "/api/v1/public", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for public route, got %d", w.Code)
	}
}

func TestAuthMiddleware_AdminEndpoint_MissingHeader_Returns401(t *testing.T) {
	r := setupAuthTestRouter()

	req, _ := http.NewRequest(http.MethodGet, "/api/v1/admin-only", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 Unauthorized for missing role header, got %d. Body: %s", w.Code, w.Body.String())
	}

	var resp errorResponseEnvelope
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to parse json response: %v", err)
	}

	if resp.Success != false {
		t.Errorf("expected success=false, got true")
	}
	if resp.Error == nil || resp.Error.Code != "AUTHENTICATION_REQUIRED" {
		t.Errorf("expected error code AUTHENTICATION_REQUIRED, got %v", resp.Error)
	}
}

func TestAuthMiddleware_AdminEndpoint_InsufficientRole_Returns403(t *testing.T) {
	r := setupAuthTestRouter()

	req, _ := http.NewRequest(http.MethodGet, "/api/v1/admin-only", nil)
	req.Header.Set("X-User-Roles", "PASSENGER")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for PASSENGER on admin route, got %d. Body: %s", w.Code, w.Body.String())
	}

	var resp errorResponseEnvelope
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to parse json response: %v", err)
	}

	if resp.Success != false {
		t.Errorf("expected success=false, got true")
	}
	if resp.Error == nil || resp.Error.Code != "ROLE_REQUIRED" {
		t.Errorf("expected error code ROLE_REQUIRED, got %v", resp.Error)
	}
}

func TestAuthMiddleware_AdminEndpoint_ValidAdminRole_Returns200(t *testing.T) {
	r := setupAuthTestRouter()

	req, _ := http.NewRequest(http.MethodGet, "/api/v1/admin-only", nil)
	req.Header.Set("X-User-Roles", "ADMIN")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for ADMIN role, got %d. Body: %s", w.Code, w.Body.String())
	}
}

func TestAuthMiddleware_AdminEndpoint_SingularHeader_Returns200(t *testing.T) {
	r := setupAuthTestRouter()

	req, _ := http.NewRequest(http.MethodGet, "/api/v1/admin-only", nil)
	req.Header.Set("X-User-Role", "ADMIN")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for X-User-Role: ADMIN, got %d", w.Code)
	}
}

func TestAuthMiddleware_AdminEndpoint_CaseInsensitiveRole_Returns200(t *testing.T) {
	r := setupAuthTestRouter()

	req, _ := http.NewRequest(http.MethodGet, "/api/v1/admin-only", nil)
	req.Header.Set("X-User-Roles", "admin")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for lowercase admin role, got %d", w.Code)
	}
}

func TestAuthMiddleware_AdminEndpoint_MultipleCommaRoles_Returns200(t *testing.T) {
	r := setupAuthTestRouter()

	req, _ := http.NewRequest(http.MethodGet, "/api/v1/admin-only", nil)
	req.Header.Set("X-User-Roles", "PASSENGER, ADMIN")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK when ADMIN is one of multiple roles, got %d", w.Code)
	}
}

func TestAuthMiddleware_MultiRoleEndpoint_GateAgentAllowed(t *testing.T) {
	r := setupAuthTestRouter()

	// GATE_AGENT should be allowed on agent-or-admin
	req, _ := http.NewRequest(http.MethodGet, "/api/v1/agent-or-admin", nil)
	req.Header.Set("X-User-Roles", "GATE_AGENT")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for GATE_AGENT, got %d", w.Code)
	}

	// PASSENGER should be rejected with 403
	req2, _ := http.NewRequest(http.MethodGet, "/api/v1/agent-or-admin", nil)
	req2.Header.Set("X-User-Roles", "PASSENGER")
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req2)

	if w2.Code != http.StatusForbidden {
		t.Fatalf("expected 403 Forbidden for PASSENGER on agent-or-admin route, got %d", w2.Code)
	}
}
