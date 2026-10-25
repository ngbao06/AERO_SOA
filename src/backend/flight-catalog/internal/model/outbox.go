package model

import (
	"time"
)

// OutboxEvent represents a domain event stored transactionally in PostgreSQL before publishing
type OutboxEvent struct {
	ID          string     `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	EventID     string     `gorm:"type:uuid;not null" json:"eventId"`
	EventType   string     `gorm:"type:varchar(64);not null" json:"eventType"`
	RoutingKey  string     `gorm:"type:varchar(128);not null" json:"routingKey"`
	Payload     []byte     `gorm:"type:jsonb;not null" json:"payload"`
	Status      string     `gorm:"type:varchar(20);not null;default:'PENDING'" json:"status"` // PENDING, PUBLISHED, FAILED
	RetryCount  int        `gorm:"not null;default:0" json:"retryCount"`
	LastError   string     `gorm:"type:text" json:"lastError,omitempty"`
	CreatedAt   time.Time  `gorm:"not null;default:now()" json:"createdAt"`
	PublishedAt *time.Time `json:"publishedAt,omitempty"`
}

func (OutboxEvent) TableName() string {
	return "flight_outbox_events"
}
