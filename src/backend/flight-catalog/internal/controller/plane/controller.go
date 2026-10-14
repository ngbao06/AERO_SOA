package plane

import (
	"math"
	"net/http"
	"strconv"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	"github.com/aero-soa/flight-catalog-service/internal/dto/response"
	planeSvc "github.com/aero-soa/flight-catalog-service/internal/service/plane"
	"github.com/gin-gonic/gin"
)

// Controller handles HTTP requests for the planes resource.
type Controller struct {
	svc *planeSvc.Service
}

func NewController(svc *planeSvc.Service) *Controller {
	return &Controller{svc: svc}
}

// List godoc: GET /api/v1/planes
func (ctrl *Controller) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	includeDeleted := c.Query("includeDeleted") == "true"

	result, err := ctrl.svc.List(
		c.Query("airlineId"),
		c.Query("status"),
		c.Query("keyword"),
		includeDeleted,
		page, pageSize,
	)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to retrieve planes", "INTERNAL_ERROR", nil)
		return
	}

	totalPages := int(math.Ceil(float64(result.Total) / float64(result.PageSize)))
	response.OK(c, http.StatusOK, "Planes retrieved successfully", response.PagedData{
		Items:      result.Items,
		Page:       result.Page,
		PageSize:   result.PageSize,
		TotalItems: int(result.Total),
		TotalPages: totalPages,
	})
}

// GetByID godoc: GET /api/v1/planes/:id
func (ctrl *Controller) GetByID(c *gin.Context) {
	plane, err := ctrl.svc.GetByID(c.Param("id"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to retrieve plane", "INTERNAL_ERROR", nil)
		return
	}
	if plane == nil {
		response.Fail(c, http.StatusNotFound, "Plane not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Plane retrieved successfully", plane)
}

// Create godoc: POST /api/v1/planes
func (ctrl *Controller) Create(c *gin.Context) {
	var req request.CreatePlaneRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error(), "VALIDATION_ERROR", nil)
		return
	}

	plane, err := ctrl.svc.Create(req)
	if err == planeSvc.ErrValidation {
		response.Fail(c, http.StatusBadRequest, "Invalid cabin layout", "VALIDATION_ERROR", nil)
		return
	}
	if err == planeSvc.ErrConflict {
		response.Fail(c, http.StatusConflict, "Registration code already exists", "RESOURCE_CONFLICT", nil)
		return
	}
	if err == planeSvc.ErrBusiness {
		response.Fail(c, http.StatusUnprocessableEntity, "Airline not found or not active", "BUSINESS_RULE_VIOLATION", nil)
		return
	}
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to create plane", "INTERNAL_ERROR", nil)
		return
	}
	response.OK(c, http.StatusCreated, "Plane created successfully", plane)
}

// Update godoc: PATCH /api/v1/planes/:id
func (ctrl *Controller) Update(c *gin.Context) {
	var req request.UpdatePlaneRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error(), "VALIDATION_ERROR", nil)
		return
	}

	plane, err := ctrl.svc.Update(c.Param("id"), req)
	if err == planeSvc.ErrValidation {
		response.Fail(c, http.StatusBadRequest, "Invalid cabin layout", "VALIDATION_ERROR", nil)
		return
	}
	if err == planeSvc.ErrConflict {
		response.Fail(c, http.StatusConflict, "Plane already used by an active flight", "RESOURCE_CONFLICT", nil)
		return
	}
	if err == planeSvc.ErrBusiness {
		response.Fail(c, http.StatusUnprocessableEntity, "Airline not found or not active", "BUSINESS_RULE_VIOLATION", nil)
		return
	}
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to update plane", "INTERNAL_ERROR", nil)
		return
	}
	if plane == nil {
		response.Fail(c, http.StatusNotFound, "Plane not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Plane updated successfully", plane)
}

// UpdateStatus godoc: PATCH /api/v1/planes/:id/status
func (ctrl *Controller) UpdateStatus(c *gin.Context) {
	var req request.UpdatePlaneStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error(), "VALIDATION_ERROR", nil)
		return
	}

	plane, err := ctrl.svc.UpdateStatus(c.Param("id"), req)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to update plane status", "INTERNAL_ERROR", nil)
		return
	}
	if plane == nil {
		response.Fail(c, http.StatusNotFound, "Plane not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Plane status updated successfully", plane)
}

// Delete godoc: DELETE /api/v1/planes/:id
func (ctrl *Controller) Delete(c *gin.Context) {
	found, conflict, err := ctrl.svc.Delete(c.Param("id"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to delete plane", "INTERNAL_ERROR", nil)
		return
	}
	if !found {
		response.Fail(c, http.StatusNotFound, "Plane not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	if conflict {
		response.Fail(c, http.StatusConflict, "Plane is referenced by active flights", "RESOURCE_CONFLICT", nil)
		return
	}
	c.Status(http.StatusNoContent)
}
