package test

import (
	"testing"

	airlineSvc "github.com/aero-soa/flight-catalog-service/internal/service/airline"
)

func TestAirlineService_ErrorTypes(t *testing.T) {
	if airlineSvc.ErrConflict.Error() != "RESOURCE_CONFLICT" {
		t.Fatalf("expected ErrConflict to be RESOURCE_CONFLICT, got %s", airlineSvc.ErrConflict.Error())
	}
}
