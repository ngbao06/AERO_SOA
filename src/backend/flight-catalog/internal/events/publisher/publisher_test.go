package publisher

import (
	"context"
	"testing"

	"github.com/aero-soa/flight-catalog-service/internal/events"
)

func TestRedactAMQPURLHidesPasswordAndProductionDoesNotRetainEvents(t *testing.T) {
	redacted := redactAMQPURL("amqp://aero_admin:super_secret_pw@message-broker:5672/aero")
	if redacted != "amqp://aero_admin:xxxxx@message-broker:5672/aero" {
		t.Fatalf("unexpected redacted URL: %s", redacted)
	}

	mem := NewMemoryPublisher()
	env, err := events.NewEnvelope("FlightCompleted", "", "flight-1", events.FlightCompletedPayload{
		FlightID:    "flight-1",
		CompletedAt: "2026-11-20T12:00:00Z",
	})
	if err != nil {
		t.Fatalf("NewEnvelope failed: %v", err)
	}
	if err := mem.PublishEvent(context.Background(), RoutingKeyFlightCompleted, env); err != nil {
		t.Fatalf("PublishEvent failed: %v", err)
	}
	if len(mem.GetPublishedEvents()) != 1 {
		t.Fatalf("expected memoryOnly publisher to capture test event, got %d", len(mem.GetPublishedEvents()))
	}

	prod := &RabbitMQPublisher{amqpURL: "amqp://u:p@localhost:5672/", memoryOnly: false}
	if len(prod.GetPublishedEvents()) != 0 {
		t.Fatalf("expected empty publishedEvents on non-memory publisher")
	}
}
