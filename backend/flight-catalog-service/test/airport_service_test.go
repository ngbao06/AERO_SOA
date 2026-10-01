package test

import (
	"testing"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	airportSvc "github.com/aero-soa/flight-catalog-service/internal/service/airport"
	"github.com/go-playground/validator/v10"
)

func TestAirportService_ErrorTypes(t *testing.T) {
	if airportSvc.ErrConflict.Error() != "RESOURCE_CONFLICT" {
		t.Fatalf("expected ErrConflict to be RESOURCE_CONFLICT, got %s", airportSvc.ErrConflict.Error())
	}
	if airportSvc.ErrBusiness.Error() != "BUSINESS_RULE_VIOLATION" {
		t.Fatalf("expected ErrBusiness to be BUSINESS_RULE_VIOLATION, got %s", airportSvc.ErrBusiness.Error())
	}
}

func TestAirport_RequestValidation(t *testing.T) {
	validate := validator.New()
	validate.SetTagName("binding")

	// 1. Valid request
	validReq := request.CreateAirportRequest{
		IataCode: "HAN",
		IcaoCode: "VVNB",
		Name:     "Noi Bai International Airport",
		City:     "Ha Noi",
		Country:  "Vietnam",
		Timezone: "Asia/Ho_Chi_Minh",
	}
	if err := validate.Struct(validReq); err != nil {
		t.Fatalf("expected valid airport request to pass, got: %v", err)
	}

	// 2. Invalid IATA length (not 3 chars)
	invalidIata := validReq
	invalidIata.IataCode = "HANOI"
	if err := validate.Struct(invalidIata); err == nil {
		t.Fatalf("expected error for IATA length != 3, got nil")
	}

	// 3. Invalid ICAO length (not 4 chars)
	invalidIcao := validReq
	invalidIcao.IcaoCode = "HAN"
	if err := validate.Struct(invalidIcao); err == nil {
		t.Fatalf("expected error for ICAO length != 4, got nil")
	}
}

func TestAirport_StatusValidation(t *testing.T) {
	validate := validator.New()
	validate.SetTagName("binding")

	validStatuses := []string{"ACTIVE", "UNDER_MAINTENANCE", "INACTIVE"}
	for _, status := range validStatuses {
		req := request.UpdateAirportStatusRequest{Status: status}
		if err := validate.Struct(req); err != nil {
			t.Errorf("expected status %s to be valid, got %v", status, err)
		}
	}

	invalidStatuses := []string{"RETIRED", "CLOSED", "UNKNOWN", "active"}
	for _, status := range invalidStatuses {
		req := request.UpdateAirportStatusRequest{Status: status}
		if err := validate.Struct(req); err == nil {
			t.Errorf("expected status %s to fail validation, got nil", status)
		}
	}
}
