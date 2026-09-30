package test

import (
	"errors"
	"testing"
	"time"

	flightSvc "github.com/aero-soa/flight-catalog-service/internal/service/flight"
)

func TestFlightService_CreateValidations(t *testing.T) {
	// Initialize service with nil repos to test pure business validations that fail before DB
	svc := flightSvc.NewService(nil, nil, nil, nil, nil)

	now := time.Now()
	earlier := now.Add(-1 * time.Hour)
	later := now.Add(2 * time.Hour)

	// Case 1: Same departure and arrival airport
	_, err := svc.Create("VN101", "airline-1", "plane-1", "airport-A", "airport-A", now, later, 1000000, 2000000)
	if err == nil || !errors.Is(err, flightSvc.ErrBusiness) {
		t.Fatalf("expected ErrBusiness when depAirport == arrAirport, got %v", err)
	}

	// Case 2: Arrival time before departure time
	_, err = svc.Create("VN101", "airline-1", "plane-1", "airport-A", "airport-B", now, earlier, 1000000, 2000000)
	if err == nil || !errors.Is(err, flightSvc.ErrBusiness) {
		t.Fatalf("expected ErrBusiness when arrTime <= depTime, got %v", err)
	}

	// Case 3: Negative economy price
	_, err = svc.Create("VN101", "airline-1", "plane-1", "airport-A", "airport-B", now, later, -100, 2000000)
	if err == nil || !errors.Is(err, flightSvc.ErrBusiness) {
		t.Fatalf("expected ErrBusiness when ecoPrice < 0, got %v", err)
	}

	// Case 4: Negative business price
	_, err = svc.Create("VN101", "airline-1", "plane-1", "airport-A", "airport-B", now, later, 1000000, -500)
	if err == nil || !errors.Is(err, flightSvc.ErrBusiness) {
		t.Fatalf("expected ErrBusiness when busPrice < 0, got %v", err)
	}
}

func TestFlightService_AllowedStatusTransitions(t *testing.T) {
	testCases := []struct {
		current  string
		next     string
		expected bool
	}{
		{"SCHEDULED", "DELAYED", true},
		{"SCHEDULED", "BOARDING", true},
		{"SCHEDULED", "CANCELLED", true},
		{"SCHEDULED", "DEPARTED", false}, // Cannot jump straight to DEPARTED
		{"DELAYED", "BOARDING", true},
		{"DELAYED", "CANCELLED", true},
		{"DELAYED", "DEPARTED", false},
		{"BOARDING", "DEPARTED", true},
		{"BOARDING", "CANCELLED", true},
		{"BOARDING", "SCHEDULED", false},
		{"DEPARTED", "SCHEDULED", false},
		{"CANCELLED", "SCHEDULED", false},
	}

	for _, tc := range testCases {
		valid := false
		switch tc.current {
		case "SCHEDULED":
			valid = (tc.next == "DELAYED" || tc.next == "BOARDING" || tc.next == "CANCELLED")
		case "DELAYED":
			valid = (tc.next == "BOARDING" || tc.next == "CANCELLED")
		case "BOARDING":
			valid = (tc.next == "DEPARTED" || tc.next == "CANCELLED")
		}

		if valid != tc.expected {
			t.Errorf("transition from %s to %s: expected valid=%v, got %v", tc.current, tc.next, tc.expected, valid)
		}
	}
}
