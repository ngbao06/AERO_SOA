package events

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

// Envelope matches shared/contracts/events/envelope.json and saga-messages.json
type Envelope struct {
	EventID       string          `json:"eventId,omitempty"`
	CommandID     string          `json:"commandId,omitempty"`
	EventType     string          `json:"eventType"`
	EventVersion  int             `json:"eventVersion"`
	OccurredAt    string          `json:"occurredAt"`
	Producer      string          `json:"producer"`
	SagaID        string          `json:"sagaId"`
	CorrelationID string          `json:"correlationId"`
	CausationID   string          `json:"causationId,omitempty"`
	Payload       json.RawMessage `json:"payload"`
}

// NewEnvelope builds a compliant AERO event envelope
func NewEnvelope(eventType string, sagaID, correlationID string, payload interface{}) (*Envelope, error) {
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	if _, err := uuid.Parse(correlationID); err != nil {
		correlationID = uuid.NewString()
	}
	if sagaID == "" {
		// RFC 4122 Nil UUID represents absence of an active Saga for standalone domain events
		sagaID = uuid.Nil.String()
	} else if _, err := uuid.Parse(sagaID); err != nil {
		sagaID = uuid.Nil.String()
	}

	return &Envelope{
		EventID:       uuid.NewString(),
		EventType:     eventType,
		EventVersion:  1,
		OccurredAt:    time.Now().UTC().Format(time.RFC3339),
		Producer:      "flight-catalog-service",
		SagaID:        sagaID,
		CorrelationID: correlationID,
		CausationID:   correlationID,
		Payload:       payloadBytes,
	}, nil
}

// FlightStatusChangedPayload matches $defs/FlightStatusChanged in saga-messages.json
type FlightStatusChangedPayload struct {
	FlightID               string `json:"flightId"`
	OldStatus              string `json:"oldStatus"`
	NewStatus              string `json:"newStatus"`
	EstimatedDepartureTime string `json:"estimatedDepartureTime,omitempty"`
	Reason                 string `json:"reason,omitempty"`
}

// FlightDepartedPayload matches $defs/FlightDeparted in saga-messages.json
type FlightDepartedPayload struct {
	FlightID       string `json:"flightId"`
	PreviousStatus string `json:"previousStatus"`
	NewStatus      string `json:"newStatus"` // Must be "DEPARTED"
}

// SeatSnapshot captures minimal plane layout needed by Booking to materialize seats.
type SeatSnapshot struct {
	SeatNumber string `json:"seatNumber"`
	CabinClass string `json:"cabinClass"`
}

// FlightCreatedPayload matches $defs/FlightCreated in saga-messages.json
type FlightCreatedPayload struct {
	FlightID     string         `json:"flightId"`
	FlightNumber string         `json:"flightNumber"`
	PlaneID      string         `json:"planeId"`
	AirlineCode  string         `json:"airlineCode"`
	DepartureIata string       `json:"departureIata"`
	ArrivalIata string         `json:"arrivalIata"`
	Seats        []SeatSnapshot `json:"seats"`
}

// FlightCompletedPayload matches $defs/FlightCompleted in saga-messages.json
type FlightCompletedPayload struct {
	FlightID    string `json:"flightId"`
	CompletedAt string `json:"completedAt"`
}
