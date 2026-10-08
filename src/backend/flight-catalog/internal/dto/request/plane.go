package request

// CreatePlaneRequest is the body for POST /api/v1/planes.
type CreatePlaneRequest struct {
	AirlineID        string         `json:"airlineId"        binding:"required,uuid"`
	RegistrationCode string         `json:"registrationCode" binding:"required"`
	MaxSeats         int            `json:"maxSeats"         binding:"required,min=1"`
	CabinLayout      map[string]any `json:"cabinLayout"      binding:"required"`
}

// UpdatePlaneRequest is the body for PATCH /api/v1/planes/{id}.
type UpdatePlaneRequest struct {
	AirlineID        string         `json:"airlineId"        binding:"required,uuid"`
	RegistrationCode string         `json:"registrationCode" binding:"required"`
	MaxSeats         int            `json:"maxSeats"         binding:"required,min=1"`
	CabinLayout      map[string]any `json:"cabinLayout"      binding:"required"`
}

// UpdatePlaneStatusRequest is the body for PATCH /api/v1/planes/{id}/status.
type UpdatePlaneStatusRequest struct {
	Status string `json:"status" binding:"required,oneof=ACTIVE MAINTENANCE RETIRED INACTIVE"`
	Reason string `json:"reason"`
}
