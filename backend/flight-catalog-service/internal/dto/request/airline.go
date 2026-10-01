package request

// CreateAirlineRequest is the body for POST /api/v1/airlines.
type CreateAirlineRequest struct {
	Code    string `json:"code"    binding:"required"`
	Name    string `json:"name"    binding:"required"`
	Country string `json:"country" binding:"required"`
}

// UpdateAirlineRequest is the body for PATCH /api/v1/airlines/{id}.
// code and status are not allowed here.
type UpdateAirlineRequest struct {
	Name    string `json:"name"    binding:"required"`
	Country string `json:"country" binding:"required"`
}

// UpdateAirlineStatusRequest is the body for PATCH /api/v1/airlines/{id}/status.
type UpdateAirlineStatusRequest struct {
	Status string `json:"status" binding:"required,oneof=ACTIVE INACTIVE"`
	Reason string `json:"reason"`
}
