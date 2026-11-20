package publisher

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/url"
	"os"
	"sync"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/events"
	amqp "github.com/rabbitmq/amqp091-go"
)

// ErrBrokerUnavailable indicates the RabbitMQ broker is unreachable or disconnected
var ErrBrokerUnavailable = errors.New("rabbitmq broker is unavailable or not connected")

const (
	RoutingKeyFlightCreated       = "flight.created"
	RoutingKeyFlightStatusChanged = "flight.status.changed"
	RoutingKeyFlightDeparted      = "flight.departed"
	RoutingKeyFlightCompleted     = "flight.completed"
)

func redactAMQPURL(raw string) string {
	parsed, err := url.Parse(raw)
	if err != nil {
		return "[redacted-amqp-url]"
	}
	return parsed.Redacted()
}

// Publisher defines the contract for broadcasting flight domain events
type Publisher interface {
	PublishFlightStatusChanged(ctx context.Context, flightID, oldStatus, newStatus string, estDeparture *time.Time, reason string) error
	PublishFlightDeparted(ctx context.Context, flightID, previousStatus string) error
	PublishFlightCompleted(ctx context.Context, flightID string, completedAt time.Time) error
	PublishEvent(ctx context.Context, routingKey string, env *events.Envelope) error
	GetPublishedEvents() []*events.Envelope
	ClearPublishedEvents()
	IsReady() bool
	Close() error
}

// RabbitMQPublisher implements Publisher via RabbitMQ exchange
type RabbitMQPublisher struct {
	amqpURL  string
	exchange string
	mu       sync.Mutex
	pubMu    sync.Mutex // [FLT-S5-004] serializes publish & return channel consumption
	conn     *amqp.Connection
	ch       *amqp.Channel
	returns  chan amqp.Return

	// In-memory audit history for verification and fallback
	publishedEvents []*events.Envelope
	historyMu       sync.RWMutex
	memoryOnly      bool
}

func defaultExchange() string {
	if ex := os.Getenv("RABBITMQ_EVENT_EXCHANGE"); ex != "" {
		return ex
	}
	if ex := os.Getenv("RABBITMQ_EXCHANGE"); ex != "" {
		return ex
	}
	return "aero.saga.events"
}

// NewMemoryPublisher returns a broker-free publisher for unit tests.
func NewMemoryPublisher() *RabbitMQPublisher {
	return &RabbitMQPublisher{
		exchange:        defaultExchange(),
		publishedEvents: make([]*events.Envelope, 0),
		memoryOnly:      true,
	}
}

// NewPublisher initializes a new RabbitMQPublisher
func NewPublisher(amqpURL string) *RabbitMQPublisher {
	p := &RabbitMQPublisher{
		amqpURL:         amqpURL,
		exchange:        defaultExchange(),
		publishedEvents: make([]*events.Envelope, 0),
	}
	_ = p.connect()
	return p
}

// SetExchange updates the target exchange name
func (p *RabbitMQPublisher) SetExchange(exchange string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.exchange = exchange
}

// IsReady checks whether broker connection and channel are active
func (p *RabbitMQPublisher) IsReady() bool {
	if p == nil {
		return false
	}
	if p.memoryOnly {
		return true
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.conn != nil && !p.conn.IsClosed() && p.ch != nil && !p.ch.IsClosed()
}

func (p *RabbitMQPublisher) connect() error {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.ch != nil && !p.ch.IsClosed() {
		return nil
	}

	if p.amqpURL == "" {
		return nil
	}

	conn, err := amqp.DialConfig(p.amqpURL, amqp.Config{
		Dial: amqp.DefaultDial(3 * time.Second),
	})
	if err != nil {
		log.Printf("[RabbitMQ-Publisher] Dial warning: %v (operating in fallback mode)", err)
		return err
	}

	ch, err := conn.Channel()
	if err != nil {
		_ = conn.Close()
		log.Printf("[RabbitMQ-Publisher] Channel error: %v", err)
		return err
	}

	// [FLT-S5-004] Put channel in confirm mode to guarantee delivery confirmation
	if err := ch.Confirm(false); err != nil {
		_ = ch.Close()
		_ = conn.Close()
		log.Printf("[RabbitMQ-Publisher] Confirm mode error: %v", err)
		return err
	}

	p.returns = ch.NotifyReturn(make(chan amqp.Return, 100))

	err = ch.ExchangeDeclare(
		p.exchange,
		"topic",
		true,  // durable
		false, // auto-deleted
		false, // internal
		false, // no-wait
		nil,
	)
	if err != nil {
		_ = ch.Close()
		_ = conn.Close()
		log.Printf("[RabbitMQ-Publisher] ExchangeDeclare error: %v", err)
		return err
	}

	p.conn = conn
	p.ch = ch
	log.Printf("[RabbitMQ-Publisher] Connected successfully to %s on exchange %s (confirm mode enabled)", redactAMQPURL(p.amqpURL), p.exchange)
	return nil
}

// PublishEvent serializes and publishes an AERO event envelope with publisher confirms & unroutable detection
func (p *RabbitMQPublisher) PublishEvent(ctx context.Context, routingKey string, env *events.Envelope) error {
	body, err := json.Marshal(env)
	if err != nil {
		return err
	}
	if p.memoryOnly {
		p.historyMu.Lock()
		p.publishedEvents = append(p.publishedEvents, env)
		p.historyMu.Unlock()
		return nil
	}

	// [FLT-S5-004] Mutex serializes publishing and return channel handling across concurrent goroutines
	p.pubMu.Lock()
	defer p.pubMu.Unlock()

	p.mu.Lock()
	ch := p.ch
	p.mu.Unlock()

	if ch == nil || ch.IsClosed() {
		if err := p.connect(); err != nil {
			return ErrBrokerUnavailable
		}
		p.mu.Lock()
		ch = p.ch
		p.mu.Unlock()
	}

	if ch == nil || ch.IsClosed() {
		return ErrBrokerUnavailable
	}

	// Drain any leftover returns from previous operations
drainLoop:
	for {
		select {
		case ret := <-p.returns:
			log.Printf("[RabbitMQ-Publisher] Dropped stale return: messageId=%s routingKey=%s", ret.MessageId, ret.RoutingKey)
		default:
			break drainLoop
		}
	}

	// [FLT-S5-004] Publish with mandatory=true and wait for publisher confirm
	deferredConfirmation, err := ch.PublishWithDeferredConfirmWithContext(
		ctx,
		p.exchange,
		routingKey,
		true, // mandatory: trigger return if unroutable
		false, // immediate
		amqp.Publishing{
			ContentType:  "application/json",
			DeliveryMode: amqp.Persistent,
			Timestamp:    time.Now().UTC(),
			Type:         env.EventType,
			MessageId:    env.EventID,
			Body:         body,
		},
	)
	if err != nil {
		return err
	}

	if deferredConfirmation != nil {
		ack, waitErr := deferredConfirmation.WaitContext(ctx)
		if waitErr != nil {
			return fmt.Errorf("wait for publish confirmation: %w", waitErr)
		}
		if !ack {
			return fmt.Errorf("broker NACK received for event %s", env.EventID)
		}
	}

	// Drain unroutable return for this message under pubMu lock
	select {
	case ret := <-p.returns:
		if ret.MessageId == env.EventID {
			return fmt.Errorf("unroutable message %s returned: replyCode=%d replyText=%s exchange=%s routingKey=%s",
				env.EventID, ret.ReplyCode, ret.ReplyText, ret.Exchange, ret.RoutingKey)
		}
		log.Printf("[RabbitMQ-Publisher] WARNING: Unroutable return for message %s (routingKey=%s)", ret.MessageId, ret.RoutingKey)
	default:
	}

	// Only keep in-memory event history for unit tests running NewMemoryPublisher().
	if p.memoryOnly {
		p.historyMu.Lock()
		p.publishedEvents = append(p.publishedEvents, env)
		p.historyMu.Unlock()
	}

	return nil
}

// PublishFlightStatusChanged broadcasts status changes to aero.events
func (p *RabbitMQPublisher) PublishFlightStatusChanged(ctx context.Context, flightID, oldStatus, newStatus string, estDeparture *time.Time, reason string) error {
	payload := events.FlightStatusChangedPayload{
		FlightID:  flightID,
		OldStatus: oldStatus,
		NewStatus: newStatus,
		Reason:    reason,
	}
	if estDeparture != nil {
		payload.EstimatedDepartureTime = estDeparture.UTC().Format(time.RFC3339)
	}

	env, err := events.NewEnvelope("FlightStatusChanged", "", flightID, payload)
	if err != nil {
		return err
	}

	return p.PublishEvent(ctx, RoutingKeyFlightStatusChanged, env)
}

// PublishFlightDeparted emits domain event when a flight departs (FR-CAT-05)
func (p *RabbitMQPublisher) PublishFlightDeparted(ctx context.Context, flightID, previousStatus string) error {
	payload := events.FlightDepartedPayload{
		FlightID:       flightID,
		PreviousStatus: previousStatus,
		NewStatus:      "DEPARTED",
	}

	env, err := events.NewEnvelope("FlightDeparted", "", flightID, payload)
	if err != nil {
		return err
	}

	return p.PublishEvent(ctx, RoutingKeyFlightDeparted, env)
}

// PublishFlightCompleted emits domain event when flight finishes journey
func (p *RabbitMQPublisher) PublishFlightCompleted(ctx context.Context, flightID string, completedAt time.Time) error {
	payload := events.FlightCompletedPayload{
		FlightID:    flightID,
		CompletedAt: completedAt.UTC().Format(time.RFC3339),
	}

	env, err := events.NewEnvelope("FlightCompleted", "", flightID, payload)
	if err != nil {
		return err
	}

	return p.PublishEvent(ctx, RoutingKeyFlightCompleted, env)
}

// PublishFlightCreated emits domain event when a flight is created with its plane seat snapshot.
func (p *RabbitMQPublisher) PublishFlightCreated(ctx context.Context, payload events.FlightCreatedPayload) error {
	env, err := events.NewEnvelope("FlightCreated", "", payload.FlightID, payload)
	if err != nil {
		return err
	}
	return p.PublishEvent(ctx, RoutingKeyFlightCreated, env)
}

// GetPublishedEvents retrieves logged events for assertions
func (p *RabbitMQPublisher) GetPublishedEvents() []*events.Envelope {
	p.historyMu.RLock()
	defer p.historyMu.RUnlock()
	copied := make([]*events.Envelope, len(p.publishedEvents))
	copy(copied, p.publishedEvents)
	return copied
}

// ClearPublishedEvents resets history
func (p *RabbitMQPublisher) ClearPublishedEvents() {
	p.historyMu.Lock()
	defer p.historyMu.Unlock()
	p.publishedEvents = make([]*events.Envelope, 0)
}

// Close gracefully closes amqp connections
func (p *RabbitMQPublisher) Close() error {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.ch != nil && !p.ch.IsClosed() {
		_ = p.ch.Close()
	}
	if p.conn != nil && !p.conn.IsClosed() {
		_ = p.conn.Close()
	}
	return nil
}
