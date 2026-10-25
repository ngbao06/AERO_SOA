package postgres

import (
	"fmt"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/model"
	"gorm.io/gorm"
)

// InboxRepo manages idempotency deduplication records in PostgreSQL.
type InboxRepo struct {
	db *gorm.DB
}

// NewInboxRepo creates a new Inbox repository instance and verifies schema.
func NewInboxRepo(db *gorm.DB) *InboxRepo {
	repo := &InboxRepo{db: db}
	if err := repo.AutoMigrate(); err != nil {
		panic(fmt.Sprintf("inbox automigrate failed: %v", err))
	}
	return repo
}

// AutoMigrate creates the flight_inbox_events table if not exists.
func (r *InboxRepo) AutoMigrate() error {
	return r.db.AutoMigrate(&model.InboxEvent{})
}

// TryAcquire atomically attempts to insert a record for messageID with ON CONFLICT DO NOTHING.
// Returns acquired=true if inserted (first time seen), false if duplicate.
func (r *InboxRepo) TryAcquire(messageID, eventType, producer string) (bool, error) {
	if messageID == "" {
		return false, fmt.Errorf("empty messageID")
	}
	now := time.Now().UTC()
	res := r.db.Exec(`
		INSERT INTO flight_inbox_events (message_id, event_type, producer, processed_at)
		VALUES (?, ?, ?, ?)
		ON CONFLICT (message_id) DO NOTHING
	`, messageID, eventType, producer, now)
	if res.Error != nil {
		return false, res.Error
	}
	return res.RowsAffected > 0, nil
}

// HasProcessed checks whether a message/event ID has already been recorded.
func (r *InboxRepo) HasProcessed(messageID string) (bool, error) {
	if messageID == "" {
		return false, nil
	}
	var count int64
	err := r.db.Model(&model.InboxEvent{}).
		Where("message_id = ?", messageID).
		Count(&count).Error
	return count > 0, err
}
