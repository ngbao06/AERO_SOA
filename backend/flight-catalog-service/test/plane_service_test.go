package test

import (
	"testing"

	planeSvc "github.com/aero-soa/flight-catalog-service/internal/service/plane"
)

func TestPlaneService_ErrorTypes(t *testing.T) {
	if planeSvc.ErrConflict.Error() != "RESOURCE_CONFLICT" {
		t.Fatalf("expected ErrConflict to be RESOURCE_CONFLICT, got %s", planeSvc.ErrConflict.Error())
	}
	if planeSvc.ErrBusiness.Error() != "BUSINESS_RULE_VIOLATION" {
		t.Fatalf("expected ErrBusiness to be BUSINESS_RULE_VIOLATION, got %s", planeSvc.ErrBusiness.Error())
	}
}
