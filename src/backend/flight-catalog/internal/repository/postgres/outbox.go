package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/model"
	"gorm.io/gorm"
)

// OutboxRepo manages transactional event storage in PostgreSQL
type OutboxRepo struct {
	db *gorm.DB
}

// NewOutboxRepo creates a new Outbox repository instance and verifies schema migration
func NewOutboxRepo(db *gorm.DB) *OutboxRepo {
	repo := &OutboxRepo{db: db}
	if err := repo.AutoMigrate(); err != nil {
		panic(fmt.Sprintf("outbox automigrate failed: %v", err))
	}
	return repo
}

// AutoMigrate ensures the flight_outbox_events table exists
func (r *OutboxRepo) AutoMigrate() error {
	return r.db.AutoMigrate(&model.OutboxEvent{})
}

// InsertTx inserts an outbox event within an existing SQL transaction
func (r *OutboxRepo) InsertTx(tx *gorm.DB, event *model.OutboxEvent) error {
	if event.CreatedAt.IsZero() {
		event.CreatedAt = time.Now().UTC()
	}
	if event.Status == "" {
		event.Status = "PENDING"
	}
	return tx.Create(event).Error
}

// ClaimPending atomically claims pending outbox records using FOR UPDATE SKIP LOCKED
// to prevent multiple concurrent workers or service replicas from duplicate publishing.
func (r *OutboxRepo) ClaimPending(limit int) ([]model.OutboxEvent, error) {
	if limit <= 0 {
		limit = 50
	}
	var claimed []model.OutboxEvent
	err := r.db.Transaction(func(tx *gorm.DB) error {
		err := tx.Raw(`
			WITH ready AS (
				SELECT id
				FROM flight_outbox_events
				WHERE status = 'PENDING'
				ORDER BY created_at ASC
				LIMIT ?
				FOR UPDATE SKIP LOCKED
			), updated AS (
				UPDATE flight_outbox_events o
				SET status = 'PROCESSING'
				FROM ready
				WHERE o.id = ready.id
				RETURNING o.*
			)
			SELECT * FROM updated
		`, limit).Scan(&claimed).Error
		return err
	})
	return claimed, err
}

// ListPending returns pending events ordered by creation timestamp (fallback / inspection)
func (r *OutboxRepo) ListPending(limit int) ([]model.OutboxEvent, error) {
	if limit <= 0 {
		limit = 50
	}
	var events []model.OutboxEvent
	err := r.db.Where("status = ?", "PENDING").
		Order("created_at ASC").
		Limit(limit).
		Find(&events).Error
	return events, err
}

// MarkPublished updates the claimed outbox event status to PUBLISHED using CAS and checks RowsAffected
func (r *OutboxRepo) MarkPublished(id string) (bool, error) {
	now := time.Now().UTC()
	res := r.db.Model(&model.OutboxEvent{}).
		Where("id = ? AND status IN ('PROCESSING', 'PENDING')", id).
		Updates(map[string]any{
			"status":       "PUBLISHED",
			"published_at": &now,
			"last_error":   "",
		})
	return res.RowsAffected > 0, res.Error
}

// UpdatePayload updates the JSON payload of an outbox record
func (r *OutboxRepo) UpdatePayload(id string, payload []byte) error {
	return r.db.Model(&model.OutboxEvent{}).
		Where("id = ? AND status IN ('PENDING', 'PROCESSING')", id).
		Update("payload", payload).Error
}

// MarkFailed records a failed publish attempt, increments retry count, and reverts to PENDING or FAILED
func (r *OutboxRepo) MarkFailed(id string, errMsg string) error {
	return r.db.Exec(`
		UPDATE flight_outbox_events
		SET retry_count = retry_count + 1,
		    last_error = ?,
		    status = CASE WHEN retry_count + 1 >= 5 THEN 'FAILED' ELSE 'PENDING' END
		WHERE id = ? AND status = 'PROCESSING'
	`, errMsg, id).Error
}

// CountPending returns the number of currently un-published outbox records
func (r *OutboxRepo) CountPending(ctx context.Context) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&model.OutboxEvent{}).
		Where("status IN ('PENDING', 'PROCESSING')").
		Count(&count).Error
	return count, err
}
