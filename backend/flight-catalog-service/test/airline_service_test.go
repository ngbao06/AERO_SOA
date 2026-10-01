package test

import (
	"testing"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	airlineSvc "github.com/aero-soa/flight-catalog-service/internal/service/airline"
	"github.com/go-playground/validator/v10"
)

func TestAirlineService_ErrorTypes(t *testing.T) {
	if airlineSvc.ErrConflict.Error() != "RESOURCE_CONFLICT" {
		t.Fatalf("expected ErrConflict to be RESOURCE_CONFLICT, got %s", airlineSvc.ErrConflict.Error())
	}
}

func TestAirline_RequestValidation(t *testing.T) {
	validate := validator.New()
	validate.SetTagName("binding")

	// 1. Valid request
	validReq := request.CreateAirlineRequest{
		Code:    "VN",
		Name:    "Vietnam Airlines",
		Country: "Vietnam",
	}
	if err := validate.Struct(validReq); err != nil {
		t.Fatalf("expected valid airline request to pass, got: %v", err)
	}

	// 2. Missing code
	invalidReq := validReq
	invalidReq.Code = ""
	if err := validate.Struct(invalidReq); err == nil {
		t.Fatalf("expected error for empty airline code, got nil")
	}
}

func TestAirline_StatusValidation(t *testing.T) {
	validate := validator.New()
	validate.SetTagName("binding")

	validStatuses := []string{"ACTIVE", "INACTIVE"}
	for _, status := range validStatuses {
		req := request.UpdateAirlineStatusRequest{Status: status}
		if err := validate.Struct(req); err != nil {
			t.Errorf("expected status %s to be valid, got %v", status, err)
		}
	}

	invalidStatuses := []string{"UNDER_MAINTENANCE", "RETIRED", "active", "UNKNOWN"}
	for _, status := range invalidStatuses {
		req := request.UpdateAirlineStatusRequest{Status: status}
		if err := validate.Struct(req); err == nil {
			t.Errorf("expected status %s to fail validation, got nil", status)
		}
	}
}
