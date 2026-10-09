package test

import (
	"testing"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	planeSvc "github.com/aero-soa/flight-catalog-service/internal/service/plane"
	"github.com/go-playground/validator/v10"
)

func TestPlaneService_ErrorTypes(t *testing.T) {
	if planeSvc.ErrConflict.Error() != "RESOURCE_CONFLICT" {
		t.Fatalf("expected ErrConflict to be RESOURCE_CONFLICT, got %s", planeSvc.ErrConflict.Error())
	}
	if planeSvc.ErrBusiness.Error() != "BUSINESS_RULE_VIOLATION" {
		t.Fatalf("expected ErrBusiness to be BUSINESS_RULE_VIOLATION, got %s", planeSvc.ErrBusiness.Error())
	}
}

func TestPlane_RequestValidation(t *testing.T) {
	validate := validator.New()
	validate.SetTagName("binding")

	// 1. Valid request
	validReq := request.CreatePlaneRequest{
		AirlineID:        "11111111-2222-3333-4444-555555555555",
		RegistrationCode: "VN-A321",
		MaxSeats:         180,
		CabinLayout:      map[string]any{"rows": 30},
	}
	if err := validate.Struct(validReq); err != nil {
		t.Fatalf("expected valid plane request to pass, got: %v", err)
	}

	// 2. Invalid AirlineID (not uuid)
	invalidReq := validReq
	invalidReq.AirlineID = "not-a-uuid"
	if err := validate.Struct(invalidReq); err == nil {
		t.Fatalf("expected error for non-uuid AirlineID, got nil")
	}

	// 3. Invalid MaxSeats (0 or negative)
	invalidSeats := validReq
	invalidSeats.MaxSeats = 0
	if err := validate.Struct(invalidSeats); err == nil {
		t.Fatalf("expected error for MaxSeats < 1, got nil")
	}
}

func TestPlane_StatusValidation(t *testing.T) {
	validate := validator.New()
	validate.SetTagName("binding")

	validStatuses := []string{"ACTIVE", "MAINTENANCE", "RETIRED", "INACTIVE"}
	for _, status := range validStatuses {
		req := request.UpdatePlaneStatusRequest{Status: status}
		if err := validate.Struct(req); err != nil {
			t.Errorf("expected status %s to be valid, got %v", status, err)
		}
	}

	invalidStatuses := []string{"DELAYED", "CANCELLED", "active", "UNKNOWN"}
	for _, status := range invalidStatuses {
		req := request.UpdatePlaneStatusRequest{Status: status}
		if err := validate.Struct(req); err == nil {
			t.Errorf("expected status %s to fail validation, got nil", status)
		}
	}
}
