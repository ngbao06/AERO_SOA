package request

import (
	"strconv"
	"strings"
)

// Price represents monetary value that can unmarshal from both JSON number and string.
type Price float64

// UnmarshalJSON unmarshals a number or quoted string decimal into Price.
func (p *Price) UnmarshalJSON(b []byte) error {
	s := strings.Trim(string(b), "\"")
	f, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return err
	}
	*p = Price(f)
	return nil
}

// Float64 converts Price to standard float64.
func (p Price) Float64() float64 {
	return float64(p)
}

// CreateFlightRequest represents the body for creating a new flight (Admin).
type CreateFlightRequest struct {
	FlightNumber       string `json:"flightNumber" binding:"required,min=2,max=10"`
	AirlineID          string `json:"airlineId" binding:"required,uuid"`
	PlaneID            string `json:"planeId" binding:"required,uuid"`
	DepartureAirportID string `json:"departureAirportId" binding:"required,uuid"`
	ArrivalAirportID   string `json:"arrivalAirportId" binding:"required,uuid"`
	DepartureTime      string `json:"departureTime" binding:"required"`
	ArrivalTime        string `json:"arrivalTime" binding:"required"`
	BasePriceEconomy   Price  `json:"basePriceEconomy" binding:"required"`
	BasePriceBusiness  Price  `json:"basePriceBusiness" binding:"required"`
}

// UpdateFlightRequest represents allowable fields when updating an existing flight (Admin).
type UpdateFlightRequest struct {
	DepartureTime     *string `json:"departureTime,omitempty"`
	ArrivalTime       *string `json:"arrivalTime,omitempty"`
	BasePriceEconomy  *Price  `json:"basePriceEconomy,omitempty"`
	BasePriceBusiness *Price  `json:"basePriceBusiness,omitempty"`
}

// UpdateFlightStatusRequest represents the body for changing a flight's operational status.
type UpdateFlightStatusRequest struct {
	Status string `json:"status" binding:"required,oneof=SCHEDULED DELAYED BOARDING DEPARTED CANCELLED"`
	Reason string `json:"reason,omitempty"`
}

// SearchFlightQuery represents query parameters for public flight search.
type SearchFlightQuery struct {
	DepartureAirport string `form:"departureAirport" binding:"required"`
	ArrivalAirport   string `form:"arrivalAirport" binding:"required"`
	DepartureDate    string `form:"departureDate" binding:"required"`
	Passengers       int    `form:"passengers"`
	CabinClass       string `form:"cabinClass"`
	Page             int    `form:"page,default=1"`
	PageSize         int    `form:"pageSize,default=20"`
	Sort             string `form:"sort"`
}

// ListFlightQuery represents query parameters for administrative flight listings.
type ListFlightQuery struct {
	Page               int    `form:"page,default=1"`
	PageSize           int    `form:"pageSize,default=20"`
	FlightNumber       string `form:"flightNumber"`
	AirlineID          string `form:"airlineId"`
	PlaneID            string `form:"planeId"`
	DepartureAirportID string `form:"departureAirportId"`
	ArrivalAirportID   string `form:"arrivalAirportId"`
	Status             string `form:"status"`
	From               string `form:"from"`
	To                 string `form:"to"`
	IncludeDeleted     bool   `form:"includeDeleted"`
}
