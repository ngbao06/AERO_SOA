package flight

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	"github.com/aero-soa/flight-catalog-service/internal/dto/response"
	flightSvc "github.com/aero-soa/flight-catalog-service/internal/service/flight"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// Controller handles HTTP requests for flights.
type Controller struct {
	svc *flightSvc.Service
}

// NewController creates a new Controller.
func NewController(svc *flightSvc.Service) *Controller {
	return &Controller{svc: svc}
}

// List godoc: GET /api/v1/flights
func (ctrl *Controller) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	includeDeleted := c.Query("includeDeleted") == "true"

	result, err := ctrl.svc.List(
		c.Query("flightNumber"),
		c.Query("airlineId"),
		c.Query("planeId"),
		c.Query("departureAirportId"),
		c.Query("arrivalAirportId"),
		c.Query("status"),
		c.Query("from"),
		c.Query("to"),
		includeDeleted,
		page,
		pageSize,
	)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to retrieve flights", "INTERNAL_ERROR", nil)
		return
	}

	items := make([]response.FlightResponse, len(result.Items))
	for i := range result.Items {
		items[i] = response.ToFlightResponse(&result.Items[i])
	}

	totalPages := int(math.Ceil(float64(result.Total) / float64(result.PageSize)))
	response.OK(c, http.StatusOK, "Flights retrieved successfully", response.PagedData{
		Items:      items,
		Page:       result.Page,
		PageSize:   result.PageSize,
		TotalItems: int(result.Total),
		TotalPages: totalPages,
	})
}

// GetByID godoc: GET /api/v1/flights/:id
func (ctrl *Controller) GetByID(c *gin.Context) {
	if _, err := uuid.Parse(c.Param("id")); err != nil {
		response.Fail(c, http.StatusBadRequest, "Invalid flight UUID", "VALIDATION_ERROR", nil)
		return
	}
	flight, err := ctrl.svc.GetByID(c.Param("id"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to retrieve flight", "INTERNAL_ERROR", nil)
		return
	}
	if flight == nil {
		response.Fail(c, http.StatusNotFound, "Flight not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	response.OK(c, http.StatusOK, "Flight retrieved successfully", response.ToFlightResponse(flight))
}

// Delete godoc: DELETE /api/v1/flights/:id
func (ctrl *Controller) Delete(c *gin.Context) {
	found, conflict, err := ctrl.svc.Delete(c.Param("id"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to delete flight", "INTERNAL_ERROR", nil)
		return
	}
	if !found {
		response.Fail(c, http.StatusNotFound, "Flight not found", "RESOURCE_NOT_FOUND", nil)
		return
	}
	if conflict {
		response.Fail(c, http.StatusConflict, "Flight has departed and cannot be deleted", "RESOURCE_CONFLICT", nil)
		return
	}
	c.Status(http.StatusNoContent)
}

// Search godoc: GET /api/v1/flights/search
func (ctrl *Controller) Search(c *gin.Context) {
	var q request.SearchFlightQuery
	if err := c.ShouldBindQuery(&q); err != nil {
		response.Fail(c, http.StatusBadRequest, "Invalid search query parameters", "VALIDATION_ERROR", []response.ErrDetail{
			{Field: "query", Issue: err.Error()},
		})
		return
	}

	if q.Page < 1 {
		q.Page = 1
	}
	if q.PageSize < 1 || q.PageSize > 100 {
		q.PageSize = 20
	}
	if q.DepartureAirport == q.ArrivalAirport {
		response.Fail(c, http.StatusBadRequest, "Departure and arrival airports must differ", "VALIDATION_ERROR", []response.ErrDetail{
			{Field: "arrivalAirport", Issue: "Must differ from departureAirport"},
		})
		return
	}

	items, total, err := ctrl.svc.Search(c.Request.Context(), q.DepartureAirport, q.ArrivalAirport, q.DepartureDate, q.Sort, q.Page, q.PageSize)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to search flights", "INTERNAL_ERROR", nil)
		return
	}

	searchItems := make([]response.FlightSearchItemResponse, len(items))
	for i := range items {
		searchItems[i] = response.ToFlightSearchItemResponse(&items[i])
	}

	totalPages := int(math.Ceil(float64(total) / float64(q.PageSize)))
	response.OK(c, http.StatusOK, "Flights search retrieved successfully", response.PagedData{
		Items:      searchItems,
		Page:       q.Page,
		PageSize:   q.PageSize,
		TotalItems: int(total),
		TotalPages: totalPages,
	})
}

// Create godoc: POST /api/v1/flights
func (ctrl *Controller) Create(c *gin.Context) {
	var req request.CreateFlightRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "Validation error", "VALIDATION_ERROR", []response.ErrDetail{
			{Field: "body", Issue: err.Error()},
		})
		return
	}

	depTime, err := time.Parse(time.RFC3339, req.DepartureTime)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "Invalid departureTime format (must be ISO-8601/RFC3339)", "VALIDATION_ERROR", []response.ErrDetail{
			{Field: "departureTime", Issue: "Must follow ISO-8601 (e.g. 2026-10-01T08:00:00Z)"},
		})
		return
	}

	arrTime, err := time.Parse(time.RFC3339, req.ArrivalTime)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "Invalid arrivalTime format (must be ISO-8601/RFC3339)", "VALIDATION_ERROR", []response.ErrDetail{
			{Field: "arrivalTime", Issue: "Must follow ISO-8601 (e.g. 2026-10-01T10:15:00Z)"},
		})
		return
	}

	flight, err := ctrl.svc.Create(
		req.FlightNumber,
		req.AirlineID,
		req.PlaneID,
		req.DepartureAirportID,
		req.ArrivalAirportID,
		depTime,
		arrTime,
		req.BasePriceEconomy.Float64(),
		req.BasePriceBusiness.Float64(),
	)
	if err != nil {
		if errors.Is(err, flightSvc.ErrConflict) {
			response.Fail(c, http.StatusConflict, err.Error(), "RESOURCE_CONFLICT", nil)
			return
		}
		if errors.Is(err, flightSvc.ErrBusiness) {
			response.Fail(c, http.StatusUnprocessableEntity, err.Error(), "BUSINESS_RULE_VIOLATION", nil)
			return
		}
		response.Fail(c, http.StatusInternalServerError, "Failed to create flight", "INTERNAL_ERROR", nil)
		return
	}

	response.OK(c, http.StatusCreated, "Flight created successfully", response.ToFlightResponse(flight))
}

// Update godoc: PATCH /api/v1/flights/:id and PUT /api/v1/flights/:id
func (ctrl *Controller) Update(c *gin.Context) {
	var req request.UpdateFlightRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "Validation error", "VALIDATION_ERROR", []response.ErrDetail{
			{Field: "body", Issue: err.Error()},
		})
		return
	}

	var depTime *time.Time
	if req.DepartureTime != nil {
		parsed, err := time.Parse(time.RFC3339, *req.DepartureTime)
		if err != nil {
			response.Fail(c, http.StatusBadRequest, "Invalid departureTime format", "VALIDATION_ERROR", []response.ErrDetail{
				{Field: "departureTime", Issue: "Must follow ISO-8601"},
			})
			return
		}
		depTime = &parsed
	}

	var arrTime *time.Time
	if req.ArrivalTime != nil {
		parsed, err := time.Parse(time.RFC3339, *req.ArrivalTime)
		if err != nil {
			response.Fail(c, http.StatusBadRequest, "Invalid arrivalTime format", "VALIDATION_ERROR", []response.ErrDetail{
				{Field: "arrivalTime", Issue: "Must follow ISO-8601"},
			})
			return
		}
		arrTime = &parsed
	}

	var ecoPrice *float64
	if req.BasePriceEconomy != nil {
		v := req.BasePriceEconomy.Float64()
		ecoPrice = &v
	}

	var busPrice *float64
	if req.BasePriceBusiness != nil {
		v := req.BasePriceBusiness.Float64()
		busPrice = &v
	}

	flight, err := ctrl.svc.Update(
		c.Param("id"),
		depTime,
		arrTime,
		ecoPrice,
		busPrice,
	)
	if err != nil {
		if errors.Is(err, flightSvc.ErrStatusTransition) {
			response.Fail(c, http.StatusConflict, err.Error(), "INVALID_STATUS_TRANSITION", nil)
			return
		}
		if errors.Is(err, flightSvc.ErrBusiness) {
			response.Fail(c, http.StatusUnprocessableEntity, err.Error(), "BUSINESS_RULE_VIOLATION", nil)
			return
		}
		response.Fail(c, http.StatusInternalServerError, "Failed to update flight", "INTERNAL_ERROR", nil)
		return
	}
	if flight == nil {
		response.Fail(c, http.StatusNotFound, "Flight not found", "RESOURCE_NOT_FOUND", nil)
		return
	}

	response.OK(c, http.StatusOK, "Flight updated successfully", response.ToFlightResponse(flight))
}

// UpdateStatus godoc: PATCH /api/v1/flights/:id/status
func (ctrl *Controller) UpdateStatus(c *gin.Context) {
	var req request.UpdateFlightStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "Validation error", "VALIDATION_ERROR", []response.ErrDetail{
			{Field: "body", Issue: err.Error()},
		})
		return
	}

	flight, err := ctrl.svc.UpdateStatus(c.Param("id"), req.Status, req.Reason)
	if err != nil {
		if errors.Is(err, flightSvc.ErrStatusTransition) {
			response.Fail(c, http.StatusConflict, fmt.Sprintf("Invalid status transition: %v", err), "INVALID_STATUS_TRANSITION", nil)
			return
		}
		response.Fail(c, http.StatusInternalServerError, "Failed to update flight status", "INTERNAL_ERROR", nil)
		return
	}
	if flight == nil {
		response.Fail(c, http.StatusNotFound, "Flight not found", "RESOURCE_NOT_FOUND", nil)
		return
	}

	response.OK(c, http.StatusOK, "Flight status updated successfully", response.ToFlightResponse(flight))
}

// CloseCheckIn godoc: POST /api/v1/flights/:id/close-checkin
func (ctrl *Controller) CloseCheckIn(c *gin.Context) {
	id := c.Param("id")
	if _, err := uuid.Parse(id); err != nil {
		response.Fail(c, http.StatusBadRequest, "Invalid flight UUID", "VALIDATION_ERROR", nil)
		return
	}

	req, err := decodeCloseCheckInRequest(c.Request.Body)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "Validation error", "VALIDATION_ERROR", []response.ErrDetail{
			{Field: "body", Issue: err.Error()},
		})
		return
	}

	flight, err := ctrl.svc.CloseCheckIn(id, req.Reason)
	if err != nil {
		if errors.Is(err, flightSvc.ErrStatusTransition) {
			response.Fail(c, http.StatusConflict, fmt.Sprintf("Invalid status transition: %v", err), "INVALID_STATUS_TRANSITION", nil)
			return
		}
		response.Fail(c, http.StatusInternalServerError, "Failed to close check-in", "INTERNAL_ERROR", nil)
		return
	}
	if flight == nil {
		response.Fail(c, http.StatusNotFound, "Flight not found", "RESOURCE_NOT_FOUND", nil)
		return
	}

	response.OK(c, http.StatusOK, "Flight check-in closed successfully, boarding started", response.ToFlightResponse(flight))
}

// GetAvailability godoc: GET /api/v1/flights/:id/availability
func (ctrl *Controller) GetAvailability(c *gin.Context) {
	if _, err := uuid.Parse(c.Param("id")); err != nil {
		response.Fail(c, http.StatusBadRequest, "Invalid flight UUID", "VALIDATION_ERROR", nil)
		return
	}

	avail, err := ctrl.svc.GetAvailability(c.Request.Context(), c.Param("id"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "Failed to retrieve flight availability", "INTERNAL_ERROR", nil)
		return
	}
	if avail == nil {
		response.Fail(c, http.StatusNotFound, "Flight not found", "RESOURCE_NOT_FOUND", nil)
		return
	}

	response.OK(c, http.StatusOK, "Flight seat availability retrieved successfully", avail)
}
