package request

// CreateAirportRequest is the body for POST /api/v1/airports.
type CreateAirportRequest struct {
	IataCode string `json:"iataCode" binding:"required,len=3,uppercase"`
	IcaoCode string `json:"icaoCode" binding:"required,len=4,uppercase"`
	Name     string `json:"name"     binding:"required"`
	City     string `json:"city"     binding:"required"`
	Country  string `json:"country"  binding:"required"`
	Timezone string `json:"timezone" binding:"required"`
}

// UpdateAirportRequest is the body for PATCH /api/v1/airports/{id}.
// Only these fields are allowed to change; iataCode, icaoCode and status are not here.
type UpdateAirportRequest struct {
	Name     string `json:"name"     binding:"required"`
	City     string `json:"city"     binding:"required"`
	Country  string `json:"country"  binding:"required"`
	Timezone string `json:"timezone" binding:"required"`
}

// UpdateAirportStatusRequest is the body for PATCH /api/v1/airports/{id}/status.
type UpdateAirportStatusRequest struct {
	Status string `json:"status" binding:"required,oneof=ACTIVE UNDER_MAINTENANCE INACTIVE"`
	Reason string `json:"reason"`
}
