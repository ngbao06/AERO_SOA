package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/model"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

const (
	defaultOutboxLeaseTTL = 30 * time.Second
	maxOutboxRetries      = 5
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
	now := time.Now().UTC()
	if event.CreatedAt.IsZero() {
		event.CreatedAt = now
	}
	if event.NextAttemptAt.IsZero() {
		event.NextAttemptAt = now
	}
	if event.Status == "" {
		event.Status = "PENDING"
	}
	return tx.Create(event).Error
}

// ClaimPending atomically claims due PENDING or lease-expired PROCESSING outbox records.
func (r *OutboxRepo) ClaimPending(limit int) ([]model.OutboxEvent, error) {
	return r.ClaimPendingWithLease(context.Background(), limit, "flight-outbox-worker", defaultOutboxLeaseTTL)
}

// ClaimPendingWithLease atomically claims PENDING events due for retry and PROCESSING events whose lease expired.
func (r *OutboxRepo) ClaimPendingWithLease(ctx context.Context, limit int, workerID string, leaseTTL time.Duration) ([]model.OutboxEvent, error) {
	if limit <= 0 {
		limit = 50
	}
	if workerID == "" {
		workerID = "flight-outbox-worker"
	}
	if leaseTTL <= 0 {
		leaseTTL = defaultOutboxLeaseTTL
	}

	now := time.Now().UTC()
	leaseUntil := now.Add(leaseTTL)
	claimToken := uuid.NewString()

	var claimed []model.OutboxEvent
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return tx.Raw(`
			WITH ready AS (
				SELECT id
				FROM flight_outbox_events
				WHERE (status = 'PENDING' AND next_attempt_at <= ?)
				   OR (status = 'PROCESSING' AND (lease_expires_at IS NULL OR lease_expires_at <= ?))
				ORDER BY created_at ASC
				LIMIT ?
				FOR UPDATE SKIP LOCKED
			), updated AS (
				UPDATE flight_outbox_events o
				SET status = 'PROCESSING',
				    claim_token = CAST(? AS uuid),
				    claimed_by = ?,
				    lease_expires_at = ?
				FROM ready
				WHERE o.id = ready.id
				RETURNING o.*
			)
			SELECT * FROM updated
			ORDER BY created_at ASC
		`, now, now, limit, claimToken, workerID, leaseUntil).Scan(&claimed).Error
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

// MarkPublished updates the claimed outbox event status to PUBLISHED using CAS.
func (r *OutboxRepo) MarkPublished(id string) (bool, error) {
	now := time.Now().UTC()
	res := r.db.Model(&model.OutboxEvent{}).
		Where("id = ? AND status IN ('PROCESSING', 'PENDING')", id).
		Updates(map[string]any{
			"status":           "PUBLISHED",
			"published_at":     &now,
			"last_error":       "",
			"claim_token":      nil,
			"claimed_by":       "",
			"lease_expires_at": nil,
		})
	return res.RowsAffected > 0, res.Error
}

// MarkPublishedWithToken marks an outbox event PUBLISHED only if the caller still holds the matching claim_token lease.
func (r *OutboxRepo) MarkPublishedWithToken(id, claimToken string) (bool, error) {
	if claimToken == "" {
		return r.MarkPublished(id)
	}
	now := time.Now().UTC()
	res := r.db.Model(&model.OutboxEvent{}).
		Where("id = ? AND status = 'PROCESSING' AND claim_token = ?", id, claimToken).
		Updates(map[string]any{
			"status":           "PUBLISHED",
			"published_at":     &now,
			"last_error":       "",
			"claim_token":      nil,
			"claimed_by":       "",
			"lease_expires_at": nil,
		})
	return res.RowsAffected > 0, res.Error
}

// UpdatePayload updates the JSON payload of an outbox record
func (r *OutboxRepo) UpdatePayload(id string, payload []byte) error {
	return r.db.Model(&model.OutboxEvent{}).
		Where("id = ? AND status IN ('PENDING', 'PROCESSING')", id).
		Update("payload", payload).Error
}

// MarkFailed records a failed publish attempt, increments retry count, and reverts to PENDING or FAILED.
func (r *OutboxRepo) MarkFailed(id string, errMsg string) error {
	_, err := r.MarkFailedWithToken(id, "", errMsg, 5*time.Second)
	return err
}

// MarkFailedWithToken releases the lease and records a failed publish attempt guarded by claim_token CAS.
func (r *OutboxRepo) MarkFailedWithToken(id, claimToken, errMsg string, retryDelay time.Duration) (bool, error) {
	if retryDelay <= 0 {
		retryDelay = 5 * time.Second
	}
	nextAttempt := time.Now().UTC().Add(retryDelay)

	var res *gorm.DB
	if claimToken != "" {
		res = r.db.Exec(`
			UPDATE flight_outbox_events
			SET retry_count = retry_count + 1,
			    last_error = ?,
			    next_attempt_at = ?,
			    claim_token = NULL,
			    claimed_by = '',
			    lease_expires_at = NULL,
			    status = CASE WHEN retry_count + 1 >= ? THEN 'FAILED' ELSE 'PENDING' END
			WHERE id = ? AND status = 'PROCESSING' AND claim_token = ?
		`, errMsg, nextAttempt, maxOutboxRetries, id, claimToken)
	} else {
		res = r.db.Exec(`
			UPDATE flight_outbox_events
			SET retry_count = retry_count + 1,
			    last_error = ?,
			    next_attempt_at = ?,
			    claim_token = NULL,
			    claimed_by = '',
			    lease_expires_at = NULL,
			    status = CASE WHEN retry_count + 1 >= ? THEN 'FAILED' ELSE 'PENDING' END
			WHERE id = ? AND status = 'PROCESSING'
		`, errMsg, nextAttempt, maxOutboxRetries, id)
	}
	return res.RowsAffected > 0, res.Error
}

// CountPending returns the number of currently un-published outbox records
func (r *OutboxRepo) CountPending(ctx context.Context) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&model.OutboxEvent{}).
		Where("status IN ('PENDING', 'PROCESSING')").
		Count(&count).Error
	return count, err
}
