package response

import (
	"fmt"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/model"
)

// FlightResponse represents the standard flight data payload.
type FlightResponse struct {
	ID                 string           `json:"id"`
	FlightNumber       string           `json:"flightNumber"`
	AirlineID          string           `json:"airlineId"`
	PlaneID            string           `json:"planeId"`
	DepartureAirportID string           `json:"departureAirportId"`
	ArrivalAirportID   string           `json:"arrivalAirportId"`
	DepartureTime      string           `json:"departureTime"`
	ArrivalTime        string           `json:"arrivalTime"`
	Status             string           `json:"status"`
	BasePriceEconomy   string           `json:"basePriceEconomy"`
	BasePriceBusiness  string           `json:"basePriceBusiness"`
	CreatedAt          string           `json:"createdAt,omitempty"`
	UpdatedAt          string           `json:"updatedAt,omitempty"`
	Airline            *AirlineSummary  `json:"airline,omitempty"`
	DepartureAirport   *AirportSummary  `json:"departureAirport,omitempty"`
	ArrivalAirport     *AirportSummary  `json:"arrivalAirport,omitempty"`
	Plane              *PlaneSummary    `json:"plane,omitempty"`
}

// PlaneSummary embeds brief plane details.
type PlaneSummary struct {
	ID               string `json:"id"`
	RegistrationCode string `json:"registrationCode"`
	MaxSeats         int    `json:"maxSeats,omitempty"`
}

// AirlineSummary embeds brief airline details.
type AirlineSummary struct {
	ID   string `json:"id"`
	Code string `json:"code"`
	Name string `json:"name"`
}

// AirportSummary embeds brief airport details.
type AirportSummary struct {
	AirportID string `json:"airportId"`
	IataCode  string `json:"iataCode"`
	Name      string `json:"name,omitempty"`
	City      string `json:"city,omitempty"`
	Time      string `json:"time,omitempty"`
}

// FlightPricesSummary contains prices formatted as string decimals.
type FlightPricesSummary struct {
	Economy  string `json:"economy"`
	Business string `json:"business"`
}

// FlightSearchItemResponse matches the public search result structure from APIs.md.
type FlightSearchItemResponse struct {
	ID        string              `json:"id"`
	FlightNo  string              `json:"flightNumber"`
	Airline   AirlineSummary      `json:"airline"`
	Departure AirportSummary      `json:"departure"`
	Arrival   AirportSummary      `json:"arrival"`
	Status    string              `json:"status"`
	Prices    FlightPricesSummary `json:"prices"`
}

// ToFlightResponse converts model.Flight to FlightResponse.
func ToFlightResponse(f *model.Flight) FlightResponse {
	res := FlightResponse{
		ID:                 f.ID,
		FlightNumber:       f.FlightNumber,
		AirlineID:          f.AirlineID,
		PlaneID:            f.PlaneID,
		DepartureAirportID: f.DepartureAirportID,
		ArrivalAirportID:   f.ArrivalAirportID,
		DepartureTime:      f.DepartureTime.UTC().Format(time.RFC3339),
		ArrivalTime:        f.ArrivalTime.UTC().Format(time.RFC3339),
		Status:             f.Status,
		BasePriceEconomy:   fmt.Sprintf("%.2f", f.BasePriceEconomy),
		BasePriceBusiness:  fmt.Sprintf("%.2f", f.BasePriceBusiness),
		CreatedAt:          f.CreatedAt.UTC().Format(time.RFC3339),
		UpdatedAt:          f.UpdatedAt.UTC().Format(time.RFC3339),
	}

	if f.Airline != nil {
		res.Airline = &AirlineSummary{
			ID:   f.Airline.ID,
			Code: f.Airline.Code,
			Name: f.Airline.Name,
		}
	}
	if f.DepartureAirport != nil {
		res.DepartureAirport = &AirportSummary{
			AirportID: f.DepartureAirport.ID,
			IataCode:  f.DepartureAirport.IataCode,
			Name:      f.DepartureAirport.Name,
			City:      f.DepartureAirport.City,
			Time:      f.DepartureTime.UTC().Format(time.RFC3339),
		}
	}
	if f.ArrivalAirport != nil {
		res.ArrivalAirport = &AirportSummary{
			AirportID: f.ArrivalAirport.ID,
			IataCode:  f.ArrivalAirport.IataCode,
			Name:      f.ArrivalAirport.Name,
			City:      f.ArrivalAirport.City,
			Time:      f.ArrivalTime.UTC().Format(time.RFC3339),
		}
	}
	if f.Plane != nil {
		res.Plane = &PlaneSummary{
			ID:               f.Plane.ID,
			RegistrationCode: f.Plane.RegistrationCode,
			MaxSeats:         f.Plane.MaxSeats,
		}
	}

	return res
}

// ToFlightSearchItemResponse converts model.Flight to FlightSearchItemResponse.
func ToFlightSearchItemResponse(f *model.Flight) FlightSearchItemResponse {
	item := FlightSearchItemResponse{
		ID:       f.ID,
		FlightNo: f.FlightNumber,
		Status:   f.Status,
		Prices: FlightPricesSummary{
			Economy:  fmt.Sprintf("%.2f", f.BasePriceEconomy),
			Business: fmt.Sprintf("%.2f", f.BasePriceBusiness),
		},
	}

	if f.Airline != nil {
		item.Airline = AirlineSummary{
			ID:   f.Airline.ID,
			Code: f.Airline.Code,
			Name: f.Airline.Name,
		}
	}
	if f.DepartureAirport != nil {
		item.Departure = AirportSummary{
			AirportID: f.DepartureAirport.ID,
			IataCode:  f.DepartureAirport.IataCode,
			Time:      f.DepartureTime.UTC().Format(time.RFC3339),
		}
	}
	if f.ArrivalAirport != nil {
		item.Arrival = AirportSummary{
			AirportID: f.ArrivalAirport.ID,
			IataCode:  f.ArrivalAirport.IataCode,
			Time:      f.ArrivalTime.UTC().Format(time.RFC3339),
		}
	}

	return item
}
