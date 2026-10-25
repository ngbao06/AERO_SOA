package model

import (
	"time"
)

// InboxEvent stores processed message identifiers for idempotency deduplication.
type InboxEvent struct {
	MessageID   string    `gorm:"type:uuid;primaryKey" json:"messageId"`
	EventType   string    `gorm:"type:varchar(64);not null" json:"eventType"`
	Producer    string    `gorm:"type:varchar(64)" json:"producer"`
	ProcessedAt time.Time `gorm:"not null;default:now()" json:"processedAt"`
}

func (InboxEvent) TableName() string {
	return "flight_inbox_events"
}
