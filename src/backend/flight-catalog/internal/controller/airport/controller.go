package airport

import (
	"math"
	"net/http"
	"strconv"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	"github.com/aero-soa/flight-catalog-service/internal/dto/response"
	"github.com/aero-soa/flight-catalog-service/internal/middleware"
	airportSvc "github.com/aero-soa/flight-catalog-service/internal/service/airport"
	"github.com/gin-gonic/gin"
)

// Controller handles HTTP requests for the airports resource.
type Controller struct {
	svc *airportSvc.Service
}

func NewController(svc *airportSvc.Service) *Controller {
	return &Controller{svc: svc}
}

// List godoc: GET /api/v1/airports
func (ctrl *Controller) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	includeDeleted := c.Query("includeDeleted") == "true" && middleware.HasRole(c, "ADMIN")

	result, err := ctrl.svc.List(
		c.Query("keyword"),
		c.Query("city"),
		c.Query("country"),
		c.Query("status"),
		includeDeleted,
		page, pageSize,
	)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to retrieve airports", "INTERNAL_ERROR", nil)
		return
	}

	totalPages := int(math.Ceil(float64(result.Total) / float64(result.PageSize)))
	response.OK(c, http.StatusOK, "Airports retrieved successfully", response.PagedData{
		Items:      result.Items,
		Page:       result.Page,
		PageSize:   result.PageSize,
		TotalItems: int(result.Total),
		TotalPages: totalPages,
	})
}

// GetByID godoc: GET /api/v1/airports/:id
func (ctrl *Controller) GetByID(c *gin.Context) {
	airport, err := ctrl.svc.GetByID(c.Param("id"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to retrieve airport", "INTERNAL_ERROR", nil)
		return
	}
	if airport == nil {
		response.Fail(c, http.StatusNotFound, "Airport not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Airport retrieved successfully", airport)
}

// Create godoc: POST /api/v1/airports
func (ctrl *Controller) Create(c *gin.Context) {
	var req request.CreateAirportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error(), "VALIDATION_ERROR", nil)
		return
	}

	airport, err := ctrl.svc.Create(req)
	if err == airportSvc.ErrConflict {
		response.Fail(c, http.StatusConflict, "IATA or ICAO code already exists", "RESOURCE_CONFLICT", nil)
		return
	}
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to create airport", "INTERNAL_ERROR", nil)
		return
	}
	response.OK(c, http.StatusCreated, "Airport created successfully", airport)
}

// Update godoc: PATCH /api/v1/airports/:id
func (ctrl *Controller) Update(c *gin.Context) {
	var req request.UpdateAirportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error(), "VALIDATION_ERROR", nil)
		return
	}

	airport, err := ctrl.svc.Update(c.Param("id"), req)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to update airport", "INTERNAL_ERROR", nil)
		return
	}
	if airport == nil {
		response.Fail(c, http.StatusNotFound, "Airport not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Airport updated successfully", airport)
}

// UpdateStatus godoc: PATCH /api/v1/airports/:id/status
func (ctrl *Controller) UpdateStatus(c *gin.Context) {
	var req request.UpdateAirportStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error(), "VALIDATION_ERROR", nil)
		return
	}

	airport, err := ctrl.svc.UpdateStatus(c.Param("id"), req)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to update airport status", "INTERNAL_ERROR", nil)
		return
	}
	if airport == nil {
		response.Fail(c, http.StatusNotFound, "Airport not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Airport status updated successfully", airport)
}

// Delete godoc: DELETE /api/v1/airports/:id
func (ctrl *Controller) Delete(c *gin.Context) {
	found, conflict, err := ctrl.svc.Delete(c.Param("id"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to delete airport", "INTERNAL_ERROR", nil)
		return
	}
	if !found {
		response.Fail(c, http.StatusNotFound, "Airport not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	if conflict {
		response.Fail(c, http.StatusConflict, "Airport is referenced by active flights", "RESOURCE_CONFLICT", nil)
		return
	}
	c.Status(http.StatusNoContent)
}
