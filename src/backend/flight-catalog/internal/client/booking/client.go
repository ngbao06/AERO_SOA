package booking

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

// Seat is the Booking & Seat Service representation needed for availability.
type Seat struct {
	ID                string `json:"id"`
	SeatNumber        string `json:"seatNumber"`
	CabinClass        string `json:"cabinClass"`
	Status            string `json:"status"`
	TemporarilyLocked bool   `json:"temporarilyLocked"`
}

// SeatProvider is the cross-service boundary used by Flight Catalog.
type SeatProvider interface {
	GetSeats(ctx context.Context, flightID string) ([]Seat, error)
}

// ConfirmedBookingChecker checks via Booking Service whether a flight has CONFIRMED bookings.
type ConfirmedBookingChecker interface {
	HasConfirmedBookings(ctx context.Context, flightID string) (bool, error)
}

// Client reads authoritative seat & confirmed booking state from Booking & Seat Service.
type Client struct {
	baseURL        string
	internalSecret string
	http           *http.Client
}

// NewClient creates a Booking & Seat Service client using INTERNAL_SERVICE_SECRET from environment.
func NewClient(baseURL string, httpClient *http.Client) *Client {
	return NewClientWithSecret(baseURL, os.Getenv("INTERNAL_SERVICE_SECRET"), httpClient)
}

// NewClientWithSecret creates a Booking & Seat Service client with an explicit internal service secret.
func NewClientWithSecret(baseURL, internalSecret string, httpClient *http.Client) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 3 * time.Second}
	}
	return &Client{
		baseURL:        strings.TrimRight(baseURL, "/"),
		internalSecret: strings.TrimSpace(internalSecret),
		http:           httpClient,
	}
}

// GetSeats returns all persistent and temporary seat states for one flight.
func (c *Client) GetSeats(ctx context.Context, flightID string) ([]Seat, error) {
	if c == nil || c.baseURL == "" {
		return nil, fmt.Errorf("booking service URL is not configured")
	}
	endpoint := c.baseURL + "/api/v1/flights/" + url.PathEscape(flightID) + "/seats?includeTemporaryLocks=true"
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("build booking seat request: %w", err)
	}

	resp, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("booking seat request: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		return nil, fmt.Errorf("booking seat request returned HTTP %d", resp.StatusCode)
	}

	var envelope struct {
		Success bool            `json:"success"`
		Message string          `json:"message"`
		Error   json.RawMessage `json:"error"`
		Data    struct {
			FlightID string `json:"flightId"`
			Items    []Seat `json:"items"`
		} `json:"data"`
		Timestamp string `json:"timestamp"`
		RequestID string `json:"requestId"`
	}
	decoder := json.NewDecoder(resp.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&envelope); err != nil {
		return nil, fmt.Errorf("decode booking seat response: %w", err)
	}
	if !envelope.Success || envelope.Data.FlightID != flightID {
		return nil, fmt.Errorf("booking seat response does not match flight %s", flightID)
	}
	return envelope.Data.Items, nil
}

// HasConfirmedBookings queries Booking Service's authenticated internal endpoint to check CONFIRMED bookings.
func (c *Client) HasConfirmedBookings(ctx context.Context, flightID string) (bool, error) {
	if c == nil || c.baseURL == "" {
		return false, fmt.Errorf("booking service URL is not configured")
	}
	if c.internalSecret == "" {
		return false, fmt.Errorf("internal service secret is not configured")
	}
	endpoint := c.baseURL + "/internal/v1/flights/" + url.PathEscape(flightID) + "/confirmed-bookings"
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return false, fmt.Errorf("build booking confirmed check request: %w", err)
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("X-Internal-Service", "flight-catalog-service")
	req.Header.Set("X-Internal-Secret", c.internalSecret)

	resp, err := c.http.Do(req)
	if err != nil {
		return false, fmt.Errorf("booking confirmed check request: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		return false, fmt.Errorf("booking confirmed check returned HTTP %d", resp.StatusCode)
	}

	var envelope struct {
		Success bool `json:"success"`
		Data    struct {
			FlightID             string `json:"flightId"`
			HasConfirmedBookings bool   `json:"hasConfirmedBookings"`
			ConfirmedCount       int64  `json:"confirmedCount"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&envelope); err != nil {
		return false, fmt.Errorf("decode booking confirmed check response: %w", err)
	}
	if !envelope.Success {
		return false, fmt.Errorf("booking confirmed check returned unsuccessful response")
	}
	return envelope.Data.HasConfirmedBookings || envelope.Data.ConfirmedCount > 0, nil
}
