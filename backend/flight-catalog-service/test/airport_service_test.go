package test

import (
	"testing"

	airportSvc "github.com/aero-soa/flight-catalog-service/internal/service/airport"
)

func TestAirportService_ErrorTypes(t *testing.T) {
	if airportSvc.ErrConflict.Error() != "RESOURCE_CONFLICT" {
		t.Fatalf("expected ErrConflict to be RESOURCE_CONFLICT, got %s", airportSvc.ErrConflict.Error())
	}
	if airportSvc.ErrBusiness.Error() != "BUSINESS_RULE_VIOLATION" {
		t.Fatalf("expected ErrBusiness to be BUSINESS_RULE_VIOLATION, got %s", airportSvc.ErrBusiness.Error())
	}
}
