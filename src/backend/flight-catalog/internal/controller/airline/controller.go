package airline

import (
	"math"
	"net/http"
	"strconv"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	"github.com/aero-soa/flight-catalog-service/internal/dto/response"
	airlineSvc "github.com/aero-soa/flight-catalog-service/internal/service/airline"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// Controller handles HTTP requests for the airlines resource.
type Controller struct {
	svc *airlineSvc.Service
}

func NewController(svc *airlineSvc.Service) *Controller {
	return &Controller{svc: svc}
}

// List godoc: GET /api/v1/airlines
func (ctrl *Controller) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	includeDeleted := c.Query("includeDeleted") == "true"

	result, err := ctrl.svc.List(
		c.Query("keyword"),
		c.Query("country"),
		c.Query("status"),
		includeDeleted,
		page, pageSize,
	)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to retrieve airlines", "INTERNAL_ERROR", nil)
		return
	}

	totalPages := int(math.Ceil(float64(result.Total) / float64(result.PageSize)))
	response.OK(c, http.StatusOK, "Airlines retrieved successfully", response.PagedData{
		Items:      result.Items,
		Page:       result.Page,
		PageSize:   result.PageSize,
		TotalItems: int(result.Total),
		TotalPages: totalPages,
	})
}

// GetByID godoc: GET /api/v1/airlines/:id
func (ctrl *Controller) GetByID(c *gin.Context) {
	if _, err := uuid.Parse(c.Param("id")); err != nil {
		response.Fail(c, http.StatusBadRequest, "Invalid airline UUID", "VALIDATION_ERROR", nil)
		return
	}
	airline, err := ctrl.svc.GetByID(c.Param("id"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to retrieve airline", "INTERNAL_ERROR", nil)
		return
	}
	if airline == nil {
		response.Fail(c, http.StatusNotFound, "Airline not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Airline retrieved successfully", airline)
}

// Create godoc: POST /api/v1/airlines
func (ctrl *Controller) Create(c *gin.Context) {
	var req request.CreateAirlineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error(), "VALIDATION_ERROR", nil)
		return
	}

	airline, err := ctrl.svc.Create(req)
	if err == airlineSvc.ErrConflict {
		response.Fail(c, http.StatusConflict, "Airline code already exists", "RESOURCE_CONFLICT", nil)
		return
	}
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to create airline", "INTERNAL_ERROR", nil)
		return
	}
	response.OK(c, http.StatusCreated, "Airline created successfully", airline)
}

// Update godoc: PATCH /api/v1/airlines/:id
func (ctrl *Controller) Update(c *gin.Context) {
	var req request.UpdateAirlineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error(), "VALIDATION_ERROR", nil)
		return
	}

	airline, err := ctrl.svc.Update(c.Param("id"), req)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to update airline", "INTERNAL_ERROR", nil)
		return
	}
	if airline == nil {
		response.Fail(c, http.StatusNotFound, "Airline not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Airline updated successfully", airline)
}

// UpdateStatus godoc: PATCH /api/v1/airlines/:id/status
func (ctrl *Controller) UpdateStatus(c *gin.Context) {
	var req request.UpdateAirlineStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error(), "VALIDATION_ERROR", nil)
		return
	}

	airline, err := ctrl.svc.UpdateStatus(c.Param("id"), req)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to update airline status", "INTERNAL_ERROR", nil)
		return
	}
	if airline == nil {
		response.Fail(c, http.StatusNotFound, "Airline not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Airline status updated successfully", airline)
}

// Delete godoc: DELETE /api/v1/airlines/:id
func (ctrl *Controller) Delete(c *gin.Context) {
	found, conflict, err := ctrl.svc.Delete(c.Param("id"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to delete airline", "INTERNAL_ERROR", nil)
		return
	}
	if !found {
		response.Fail(c, http.StatusNotFound, "Airline not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	if conflict {
		response.Fail(c, http.StatusConflict, "Airline has active planes or flights", "RESOURCE_CONFLICT", nil)
		return
	}
	c.Status(http.StatusNoContent)
}
