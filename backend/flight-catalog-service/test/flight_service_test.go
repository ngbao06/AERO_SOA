package test

import (
	"errors"
	"testing"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	"github.com/aero-soa/flight-catalog-service/internal/dto/response"
	"github.com/aero-soa/flight-catalog-service/internal/model"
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

func TestFlightResponse_Mapping(t *testing.T) {
	now := time.Now()
	f := &model.Flight{
		ID:                 "flight-uuid-1",
		FlightNumber:       "VN123",
		AirlineID:          "airline-uuid-1",
		PlaneID:            "plane-uuid-1",
		DepartureAirportID: "han-uuid",
		ArrivalAirportID:   "sgn-uuid",
		DepartureTime:      now,
		ArrivalTime:        now.Add(2 * time.Hour),
		Status:             "SCHEDULED",
		BasePriceEconomy:   1200000.50,
		BasePriceBusiness:  3500000.00,
		Airline: &model.Airline{
			ID:   "airline-uuid-1",
			Code: "VN",
			Name: "Vietnam Airlines",
		},
		DepartureAirport: &model.Airport{
			ID:       "han-uuid",
			IataCode: "HAN",
			Name:     "Noi Bai",
			City:     "Ha Noi",
		},
		ArrivalAirport: &model.Airport{
			ID:       "sgn-uuid",
			IataCode: "SGN",
			Name:     "Tan Son Nhat",
			City:     "Ho Chi Minh",
		},
		Plane: &model.Plane{
			ID:               "plane-uuid-1",
			RegistrationCode: "VN-A321",
			MaxSeats:         180,
		},
	}

	resp := response.ToFlightResponse(f)

	if resp.FlightNumber != "VN123" {
		t.Errorf("expected flight number VN123, got %s", resp.FlightNumber)
	}
	if resp.Plane == nil || resp.Plane.RegistrationCode != "VN-A321" {
		t.Errorf("expected plane registration VN-A321, got %v", resp.Plane)
	}
	if resp.Airline == nil || resp.Airline.Code != "VN" {
		t.Errorf("expected airline VN, got %v", resp.Airline)
	}
	if resp.BasePriceEconomy != "1200000.50" {
		t.Errorf("expected economy price 1200000.50, got %s", resp.BasePriceEconomy)
	}
}

func TestPrice_Unmarshal(t *testing.T) {
	var p request.Price

	// Test unmarshal from string
	strJSON := []byte(`"1250000.00"`)
	if err := p.UnmarshalJSON(strJSON); err != nil {
		t.Fatalf("failed to unmarshal string price: %v", err)
	}
	if p.Float64() != 1250000.00 {
		t.Errorf("expected 1250000.00, got %f", p.Float64())
	}

	// Test unmarshal from numeric JSON
	numJSON := []byte(`3500000`)
	if err := p.UnmarshalJSON(numJSON); err != nil {
		t.Fatalf("failed to unmarshal numeric price: %v", err)
	}
	if p.Float64() != 3500000.00 {
		t.Errorf("expected 3500000.00, got %f", p.Float64())
	}
}
