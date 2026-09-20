package flight

import (
	"math"
	"net/http"
	"strconv"

	"github.com/aero-soa/flight-catalog-service/internal/dto/response"
	flightSvc "github.com/aero-soa/flight-catalog-service/internal/service/flight"
	"github.com/gin-gonic/gin"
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

// NOTE: [Tuần 3 - Flight Domain] Bỏ comment khi triển khai API Search, Create & UpdateStatus
/*
// Search godoc: GET /api/v1/flights/search
func (ctrl *Controller) Search(c *gin.Context) {
	// triển khai tìm kiếm công khai kèm chặng bay, ngày bay và lọc giá
}

// Create godoc: POST /api/v1/flights
func (ctrl *Controller) Create(c *gin.Context) {
	// triển khai tạo chuyến bay kèm validation chặng bay, giá vé
}

// UpdateStatus godoc: PATCH /api/v1/flights/:id/status
func (ctrl *Controller) UpdateStatus(c *gin.Context) {
	// triển khai chuyển đổi trạng thái (phát Saga events qua RabbitMQ khi DEPARTED)
}
*/
