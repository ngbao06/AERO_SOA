package consumer

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/events"
	"github.com/google/uuid"
	amqp "github.com/rabbitmq/amqp091-go"
)

// HandlerFunc processes a received message envelope.
type HandlerFunc func(ctx context.Context, env *events.Envelope) error

// Inbox defines the atomic idempotency deduplication interface.
type Inbox interface {
	TryAcquire(messageID, eventType, producer string) (bool, error)
	HasProcessed(messageID string) (bool, error)
}

// Consumer defines the contract for consuming messages from RabbitMQ.
type Consumer interface {
	RegisterHandler(eventType string, handler HandlerFunc)
	SetInbox(inbox Inbox)
	IsReady() bool
	Start(ctx context.Context) error
	Close() error
}

// RabbitMQConsumer consumes commands/events from RabbitMQ with explicit ACK/NACK and DLQ support.
type RabbitMQConsumer struct {
	amqpURL     string
	exchange    string
	queueName   string
	routingKeys []string
	handlers    map[string]HandlerFunc
	handlersMu  sync.RWMutex
	inbox       Inbox
	conn        *amqp.Connection
	ch          *amqp.Channel
	mu          sync.Mutex
	isClosed    bool
}

// NewConsumer initializes a RabbitMQ consumer for Flight Catalog.
func NewConsumer(amqpURL string) *RabbitMQConsumer {
	exchange := os.Getenv("RABBITMQ_COMMAND_EXCHANGE")
	if exchange == "" {
		// [FLT-S5-007] Default to Sprint DoD mandated exchange
		exchange = "aero.saga.commands"
	}
	queue := os.Getenv("RABBITMQ_FLIGHT_QUEUE")
	if queue == "" {
		queue = "flight.commands.queue"
	}

	return &RabbitMQConsumer{
		amqpURL:     amqpURL,
		exchange:    exchange,
		queueName:   queue,
		routingKeys: []string{"flight.command.#", "flight.status.#"},
		handlers:    make(map[string]HandlerFunc),
	}
}

// SetInbox attaches an idempotency inbox repository for message deduplication.
func (c *RabbitMQConsumer) SetInbox(inbox Inbox) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.inbox = inbox
}

// IsReady checks whether consumer connection and channel are active.
func (c *RabbitMQConsumer) IsReady() bool {
	if c == nil {
		return false
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.conn != nil && !c.conn.IsClosed() && c.ch != nil && !c.ch.IsClosed()
}

// RegisterHandler binds an eventType or commandType to a handler function.
func (c *RabbitMQConsumer) RegisterHandler(eventType string, handler HandlerFunc) {
	c.handlersMu.Lock()
	defer c.handlersMu.Unlock()
	c.handlers[eventType] = handler
}

// Start begins consuming messages in a blocking manner until ctx is cancelled.
func (c *RabbitMQConsumer) Start(ctx context.Context) error {
	if c.amqpURL == "" {
		log.Println("[RabbitMQ-Consumer] AMQP URL is empty, skipping consumer start")
		<-ctx.Done()
		return nil
	}

	for {
		if ctx.Err() != nil {
			return ctx.Err()
		}

		err := c.consumeLoop(ctx)
		if err != nil && ctx.Err() == nil {
			log.Printf("[RabbitMQ-Consumer] Connection lost or failed: %v. Retrying in 5 seconds...", err)
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(5 * time.Second):
			}
		} else {
			return nil
		}
	}
}

func (c *RabbitMQConsumer) consumeLoop(ctx context.Context) error {
	c.mu.Lock()
	if c.isClosed {
		c.mu.Unlock()
		return nil
	}

	conn, err := amqp.DialConfig(c.amqpURL, amqp.Config{
		Dial: amqp.DefaultDial(5 * time.Second),
	})
	if err != nil {
		c.mu.Unlock()
		return fmt.Errorf("dial %s: %w", redactAMQPURL(c.amqpURL), err)
	}

	ch, err := conn.Channel()
	if err != nil {
		_ = conn.Close()
		c.mu.Unlock()
		return fmt.Errorf("channel: %w", err)
	}

	// 1. Declare target exchange
	if err := ch.ExchangeDeclare(
		c.exchange,
		"topic",
		true,  // durable
		false, // auto-deleted
		false, // internal
		false, // no-wait
		nil,
	); err != nil {
		_ = ch.Close()
		_ = conn.Close()
		c.mu.Unlock()
		return fmt.Errorf("exchange declare: %w", err)
	}

	// 2. Declare dead-letter exchange
	dlxExchange := "aero.dlx"
	_ = ch.ExchangeDeclare(dlxExchange, "topic", true, false, false, false, nil)

	// 3. Declare queue with dead-letter exchange configuration
	queueArgs := amqp.Table{
		"x-dead-letter-exchange":    dlxExchange,
		"x-dead-letter-routing-key": "flight.dlq",
	}
	q, err := ch.QueueDeclare(
		c.queueName,
		true,  // durable
		false, // auto-deleted
		false, // exclusive
		false, // no-wait
		queueArgs,
	)
	if err != nil {
		_ = ch.Close()
		_ = conn.Close()
		c.mu.Unlock()
		return fmt.Errorf("queue declare: %w", err)
	}

	// 4. Bind queue to routing keys
	for _, rk := range c.routingKeys {
		if err := ch.QueueBind(q.Name, rk, c.exchange, false, nil); err != nil {
			_ = ch.Close()
			_ = conn.Close()
			c.mu.Unlock()
			return fmt.Errorf("queue bind %s -> %s: %w", rk, c.exchange, err)
		}
	}

	// 5. Set QoS Prefetch
	if err := ch.Qos(10, 0, false); err != nil {
		_ = ch.Close()
		_ = conn.Close()
		c.mu.Unlock()
		return fmt.Errorf("qos: %w", err)
	}

	c.conn = conn
	c.ch = ch
	c.mu.Unlock()

	msgs, err := ch.Consume(
		q.Name,
		"flight-catalog-worker",
		false, // auto-ack = false (explicit ACK required)
		false, // exclusive
		false, // no-local
		false, // no-wait
		nil,
	)
	if err != nil {
		return fmt.Errorf("consume: %w", err)
	}

	log.Printf("[RabbitMQ-Consumer] Worker listening on queue %s at %s (exchange: %s)", q.Name, redactAMQPURL(c.amqpURL), c.exchange)

	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case d, ok := <-msgs:
			if !ok {
				return errors.New("delivery channel closed")
			}
			c.processDelivery(ctx, d)
		}
	}
}

// validateEnvelope strictly checks compliance against shared/contracts/events/envelope.json schema.
func validateEnvelope(env *events.Envelope) error {
	// 1. anyOf: eventId OR commandId
	msgID := env.EventID
	if msgID == "" {
		msgID = env.CommandID
	}
	if msgID == "" {
		return errors.New("missing eventId or commandId")
	}
	if _, err := uuid.Parse(msgID); err != nil {
		return fmt.Errorf("invalid messageId UUID: %w", err)
	}

	// 2. eventType
	if strings.TrimSpace(env.EventType) == "" {
		return errors.New("missing or empty eventType")
	}

	// 3. eventVersion >= 1
	if env.EventVersion < 1 {
		return fmt.Errorf("invalid eventVersion: %d (must be >= 1)", env.EventVersion)
	}

	// 4. occurredAt format RFC3339
	if env.OccurredAt == "" {
		return errors.New("missing occurredAt")
	}
	if _, err := time.Parse(time.RFC3339, env.OccurredAt); err != nil {
		return fmt.Errorf("invalid occurredAt timestamp (must be RFC3339): %w", err)
	}

	// 5. producer
	if strings.TrimSpace(env.Producer) == "" {
		return errors.New("missing or empty producer")
	}

	// 6. sagaId format UUID
	if env.SagaID == "" {
		return errors.New("missing sagaId")
	}
	if _, err := uuid.Parse(env.SagaID); err != nil {
		return fmt.Errorf("invalid sagaId UUID: %w", err)
	}

	// 7. correlationId format UUID
	if env.CorrelationID == "" {
		return errors.New("missing correlationId")
	}
	if _, err := uuid.Parse(env.CorrelationID); err != nil {
		return fmt.Errorf("invalid correlationId UUID: %w", err)
	}

	// 8. payload must be non-empty JSON object
	trimmedPayload := bytes.TrimSpace(env.Payload)
	if len(trimmedPayload) == 0 {
		return errors.New("payload is empty")
	}
	if !bytes.HasPrefix(trimmedPayload, []byte("{")) || !bytes.HasSuffix(trimmedPayload, []byte("}")) {
		return errors.New("payload must be a valid JSON object")
	}
	var objCheck map[string]interface{}
	if err := json.Unmarshal(trimmedPayload, &objCheck); err != nil {
		return fmt.Errorf("payload is not a valid JSON object: %w", err)
	}

	return nil
}

func (c *RabbitMQConsumer) processDelivery(ctx context.Context, d amqp.Delivery) {
	// 1. Unmarshal envelope
	var env events.Envelope
	if err := json.Unmarshal(d.Body, &env); err != nil {
		log.Printf("[RabbitMQ-Consumer] Malformed JSON rejected to DLQ (DeliveryTag=%d): %v", d.DeliveryTag, err)
		_ = d.Nack(false, false)
		return
	}

	// 2. Strict envelope schema validation per shared/contracts/events/envelope.json
	if err := validateEnvelope(&env); err != nil {
		log.Printf("[RabbitMQ-Consumer] Invalid envelope schema rejected to DLQ (EventID=%s): %v", env.EventID, err)
		_ = d.Nack(false, false)
		return
	}

	msgID := env.EventID
	if msgID == "" {
		msgID = env.CommandID
	}

	// 3. [FLT-S5-001] Atomic Idempotency check via Inbox TryAcquire
	c.mu.Lock()
	inbox := c.inbox
	c.mu.Unlock()

	if inbox != nil {
		acquired, err := inbox.TryAcquire(msgID, env.EventType, env.Producer)
		if err != nil {
			log.Printf("[RabbitMQ-Consumer] Inbox atomic acquire error for %s: %v, requeuing", msgID, err)
			_ = d.Nack(false, true)
			return
		}
		if !acquired {
			log.Printf("[RabbitMQ-Consumer] Idempotency hit: message %s already seen/processed, acknowledging duplicate", msgID)
			_ = d.Ack(false)
			return
		}
	}

	// 4. Look up registered handler
	c.handlersMu.RLock()
	handler, exists := c.handlers[env.EventType]
	c.handlersMu.RUnlock()

	if !exists {
		// [FLT-S5-001] Reject to DLQ when no handler is registered. Never silently acknowledge!
		log.Printf("[RabbitMQ-Consumer] No handler for eventType=%s (RoutingKey=%s), rejecting to DLQ", env.EventType, d.RoutingKey)
		_ = d.Nack(false, false)
		return
	}

	// 5. Execute handler
	err := handler(ctx, &env)
	if err != nil {
		log.Printf("[RabbitMQ-Consumer] Handler error for eventType=%s (MessageID=%s): %v", env.EventType, msgID, err)
		_ = d.Nack(false, false)
		return
	}

	// Explicit ACK on successful processing
	_ = d.Ack(false)
}

// Close gracefully closes channel and connection.
func (c *RabbitMQConsumer) Close() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	c.isClosed = true
	if c.ch != nil && !c.ch.IsClosed() {
		_ = c.ch.Close()
	}
	if c.conn != nil && !c.conn.IsClosed() {
		_ = c.conn.Close()
	}
	return nil
}

func redactAMQPURL(raw string) string {
	parsed, err := url.Parse(raw)
	if err != nil {
		return "[redacted-amqp-url]"
	}
	return parsed.Redacted()
}
