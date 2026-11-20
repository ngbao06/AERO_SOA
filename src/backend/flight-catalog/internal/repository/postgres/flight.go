package postgres

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/model"
	"gorm.io/gorm"
)

// FlightRepo handles data access for the flights table.
type FlightRepo struct {
	db *gorm.DB
}

// NewFlightRepo creates a new FlightRepo.
func NewFlightRepo(db *gorm.DB) *FlightRepo {
	return &FlightRepo{db: db}
}

// ListFlightFilter specifies query filter parameters for flights.
type ListFlightFilter struct {
	FlightNumber       string
	AirlineID          string
	PlaneID            string
	DepartureAirportID string
	ArrivalAirportID   string
	Status             string
	From               string
	To                 string
	IncludeDeleted     bool
	Page               int
	PageSize           int
}

// List retrieves flights based on filtering criteria.
func (r *FlightRepo) List(f ListFlightFilter) ([]model.Flight, int64, error) {
	q := r.db.Model(&model.Flight{}).
		Preload("Airline").
		Preload("DepartureAirport").
		Preload("ArrivalAirport").
		Preload("Plane")

	if !f.IncludeDeleted {
		q = q.Where("deleted_at IS NULL")
	}
	if f.FlightNumber != "" {
		like := "%" + strings.ToLower(f.FlightNumber) + "%"
		q = q.Where("lower(flight_number) LIKE ?", like)
	}
	if f.AirlineID != "" {
		q = q.Where("airline_id = ?", f.AirlineID)
	}
	if f.PlaneID != "" {
		q = q.Where("plane_id = ?", f.PlaneID)
	}
	if f.DepartureAirportID != "" {
		q = q.Where("departure_airport_id = ?", f.DepartureAirportID)
	}
	if f.ArrivalAirportID != "" {
		q = q.Where("arrival_airport_id = ?", f.ArrivalAirportID)
	}
	if f.Status != "" {
		q = q.Where("status = ?", f.Status)
	}
	if f.From != "" {
		if t, err := time.Parse(time.RFC3339, f.From); err == nil {
			q = q.Where("departure_time >= ?", t)
		} else if t, err := time.Parse("2006-01-02", f.From); err == nil {
			q = q.Where("departure_time >= ?", t)
		}
	}
	if f.To != "" {
		if t, err := time.Parse(time.RFC3339, f.To); err == nil {
			q = q.Where("departure_time <= ?", t)
		} else if t, err := time.Parse("2006-01-02", f.To); err == nil {
			q = q.Where("departure_time < ?", t.Add(24*time.Hour))
		}
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var flights []model.Flight
	if f.Page < 1 {
		f.Page = 1
	}
	if f.PageSize < 1 || f.PageSize > 100 {
		f.PageSize = 20
	}
	offset := (f.Page - 1) * f.PageSize
	err := q.Order("departure_time DESC").Limit(f.PageSize).Offset(offset).Find(&flights).Error
	return flights, total, err
}

// GetByID finds a flight by ID with associations preloaded.
func (r *FlightRepo) GetByID(id string) (*model.Flight, error) {
	var f model.Flight
	err := r.db.
		Preload("Airline").
		Preload("Plane").
		Preload("DepartureAirport").
		Preload("ArrivalAirport").
		Where("id = ? AND deleted_at IS NULL", id).
		First(&f).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &f, err
}

// GetWithPlaneByID fetches a flight together with its plane cabin layout, which is
// the authoritative seat map source. The seat map must never be fabricated when the
// layout is missing.
func (r *FlightRepo) GetWithPlaneByID(id string) (*model.Flight, error) {
	var f model.Flight
	err := r.db.
		Preload("Plane").
		Where("id = ? AND deleted_at IS NULL", id).
		First(&f).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &f, err
}

// GetForVerificationByID fetches only the fields required by the booking gRPC
// contract. Avoiding the REST endpoint's association preloads keeps this hot
// path to a single database query.
func (r *FlightRepo) GetForVerificationByID(id string) (*model.Flight, error) {
	var f model.Flight
	err := r.db.
		Select("id", "status", "departure_time", "arrival_time", "base_price_economy", "base_price_business").
		Where("id = ? AND deleted_at IS NULL", id).
		Take(&f).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &f, err
}

// FlightNumberExists checks if a flight number already exists for an active flight.
func (r *FlightRepo) FlightNumberExists(flightNumber string) (bool, error) {
	var count int64
	err := r.db.Model(&model.Flight{}).
		Where("flight_number = ? AND deleted_at IS NULL", flightNumber).
		Count(&count).Error
	return count > 0, err
}

// Create inserts a new flight.
func (r *FlightRepo) Create(f *model.Flight) error {
	return r.db.Create(f).Error
}

// CreateWithOutbox inserts a new flight and its initial outbox events in one SQL transaction.
func (r *FlightRepo) CreateWithOutbox(f *model.Flight, outboxEvents ...*model.OutboxEvent) error {
	now := time.Now().UTC()
	return r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(f).Error; err != nil {
			return err
		}
		return insertOutboxTx(tx, now, outboxEvents...)
	})
}

// Save saves modified fields of a flight.
func (r *FlightRepo) Save(f *model.Flight) error {
	return r.db.Save(f).Error
}

// SoftDelete sets deleted_at timestamp.
func (r *FlightRepo) SoftDelete(id string) error {
	return r.db.Exec(
		"UPDATE flights SET deleted_at = now() WHERE id = ? AND deleted_at IS NULL", id,
	).Error
}

// SearchAll returns all active flights matching route/date without pagination so the service can apply live availability filters.
func (r *FlightRepo) SearchAll(departureAirport, arrivalAirport, departureDate, sort string) ([]model.Flight, error) {
	db, err := r.buildSearchQuery(departureAirport, arrivalAirport, departureDate, sort)
	if err != nil {
		return nil, err
	}
	var flights []model.Flight
	if err := db.Find(&flights).Error; err != nil {
		return nil, err
	}
	return flights, nil
}

// Search queries flights based on departure/arrival airport, departure date, and sort options.
func (r *FlightRepo) Search(departureAirport, arrivalAirport, departureDate, sort string, page, pageSize int) ([]model.Flight, int64, error) {
	db, err := r.buildSearchQuery(departureAirport, arrivalAirport, departureDate, sort)
	if err != nil {
		return nil, 0, err
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	var flights []model.Flight
	err = db.Limit(pageSize).Offset(offset).Find(&flights).Error
	return flights, total, err
}

func (r *FlightRepo) buildSearchQuery(departureAirport, arrivalAirport, departureDate, sort string) (*gorm.DB, error) {
	t, err := time.Parse("2006-01-02", strings.TrimSpace(departureDate))
	if err != nil {
		return nil, fmt.Errorf("invalid departureDate %q: expected YYYY-MM-DD", departureDate)
	}
	startOfDay := time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
	endOfDay := startOfDay.Add(24 * time.Hour)

	db := r.db.Model(&model.Flight{}).
		Preload("Airline").
		Preload("DepartureAirport").
		Preload("ArrivalAirport").
		Preload("Plane").
		Where("deleted_at IS NULL").
		Where("status IN ('SCHEDULED', 'DELAYED')").
		Where("airline_id IN (SELECT id FROM airlines WHERE deleted_at IS NULL AND status = 'ACTIVE')").
		Where("plane_id IN (SELECT id FROM planes WHERE deleted_at IS NULL AND status = 'ACTIVE')").
		Where("departure_time >= ? AND departure_time < ?", startOfDay, endOfDay)

	if len(departureAirport) == 36 {
		db = db.Where("departure_airport_id = ?", departureAirport)
	} else {
		db = db.Where("departure_airport_id IN (SELECT id FROM airports WHERE iata_code = ? AND deleted_at IS NULL AND status = 'ACTIVE')", strings.ToUpper(strings.TrimSpace(departureAirport)))
	}
	if len(arrivalAirport) == 36 {
		db = db.Where("arrival_airport_id = ?", arrivalAirport)
	} else {
		db = db.Where("arrival_airport_id IN (SELECT id FROM airports WHERE iata_code = ? AND deleted_at IS NULL AND status = 'ACTIVE')", strings.ToUpper(strings.TrimSpace(arrivalAirport)))
	}

	switch strings.ToLower(strings.TrimSpace(sort)) {
	case "price:asc", "price_asc":
		db = db.Order("base_price_economy ASC")
	case "price:desc", "price_desc":
		db = db.Order("base_price_economy DESC")
	case "departuretime:desc", "departure_time:desc", "departure_desc":
		db = db.Order("departure_time DESC")
	default:
		db = db.Order("departure_time ASC")
	}
	return db, nil
}

// ErrStatusConflict indicates a race condition or concurrent status transition
var ErrStatusConflict = errors.New("concurrent status conflict")

// UpdateStatus changes status with CAS optimistic check on oldStatus and returns the updated flight.
func (r *FlightRepo) UpdateStatus(id, oldStatus, nextStatus string) (*model.Flight, error) {
	return r.UpdateStatusWithOutbox(id, oldStatus, nextStatus)
}

// UpdateStatusWithOutbox changes status with CAS optimistic check and persists outbox events atomically in the same SQL transaction.
func (r *FlightRepo) UpdateStatusWithOutbox(id, oldStatus, nextStatus string, outboxEvents ...*model.OutboxEvent) (*model.Flight, error) {
	now := time.Now().UTC()
	var updated model.Flight

	err := r.db.Transaction(func(tx *gorm.DB) error {
		var rows []model.Flight
		res := tx.Raw(`
			UPDATE flights
			SET status = ?, updated_at = ?
			WHERE id = ? AND status = ? AND deleted_at IS NULL
			RETURNING *
		`, nextStatus, now, id, oldStatus).Scan(&rows)
		if res.Error != nil {
			return res.Error
		}
		if len(rows) == 0 {
			var exists bool
			_ = tx.Raw("SELECT EXISTS(SELECT 1 FROM flights WHERE id = ? AND deleted_at IS NULL)", id).Scan(&exists)
			if !exists {
				return errors.New("flight not found")
			}
			return ErrStatusConflict
		}
		updated = rows[0]

		return insertOutboxTx(tx, now, outboxEvents...)
	})

	if err != nil {
		return nil, err
	}
	return &updated, nil
}

// ClaimedStatusTransition is one atomic flight status transition claimed by a worker.
type ClaimedStatusTransition struct {
	Flight         model.Flight `gorm:"embedded"`
	PreviousStatus string       `gorm:"column:previous_status"`
}

// ListDueForBoarding returns the identifiers of flights eligible for the BOARDING
// transition: not soft deleted, still SCHEDULED or DELAYED, departure time reached.
func (r *FlightRepo) ListDueForBoarding(now time.Time, limit int) ([]string, error) {
	if limit < 1 || limit > 1000 {
		limit = 100
	}

	var ids []string
	err := r.db.Raw(`
		SELECT id
		FROM flights
		WHERE deleted_at IS NULL
		  AND status IN ('SCHEDULED', 'DELAYED')
		  AND departure_time <= ?
		ORDER BY departure_time ASC
		LIMIT ?
	`, now.UTC(), limit).Scan(&ids).Error
	return ids, err
}

// ClaimForBoarding atomically moves one eligible flight to BOARDING and optionally persists an outbox event in the same transaction.
func (r *FlightRepo) ClaimForBoarding(id string, now time.Time, outboxEvent ...*model.OutboxEvent) (ClaimedStatusTransition, bool, error) {
	var transition ClaimedStatusTransition
	var claimed bool

	err := r.db.Transaction(func(tx *gorm.DB) error {
		var rows []ClaimedStatusTransition
		err := tx.Raw(`
			WITH due AS (
				SELECT id, status::text AS previous_status
				FROM flights
				WHERE id = ?
				  AND deleted_at IS NULL
				  AND status IN ('SCHEDULED', 'DELAYED')
				  AND departure_time <= ?
				FOR UPDATE SKIP LOCKED
			), updated AS (
				UPDATE flights AS flight
				SET status = 'BOARDING', updated_at = ?
				FROM due
				WHERE flight.id = due.id
				RETURNING flight.*, due.previous_status
			)
			SELECT * FROM updated
		`, id, now.UTC(), time.Now().UTC()).Scan(&rows).Error
		if err != nil {
			return err
		}
		if len(rows) == 0 {
			claimed = false
			return nil
		}

		transition = rows[0]
		claimed = true

		if len(outboxEvent) > 0 && outboxEvent[0] != nil {
			evt := outboxEvent[0]
			if err := patchBoardingOutboxPreviousStatus(evt, transition.PreviousStatus); err != nil {
				return err
			}
			return insertOutboxTx(tx, time.Now().UTC(), evt)
		}
		return nil
	})

	return transition, claimed, err
}

// ListDueForCompletion returns identifiers of DEPARTED flights whose arrival_time has elapsed.
func (r *FlightRepo) ListDueForCompletion(now time.Time, limit int) ([]string, error) {
	if limit < 1 || limit > 1000 {
		limit = 100
	}

	var ids []string
	err := r.db.Raw(`
		SELECT id
		FROM flights
		WHERE deleted_at IS NULL
		  AND status = 'DEPARTED'
		  AND arrival_time <= ?
		ORDER BY arrival_time ASC
		LIMIT ?
	`, now.UTC(), limit).Scan(&ids).Error
	return ids, err
}

// ClaimForCompletion atomically transitions one due DEPARTED flight to COMPLETED and persists outbox events.
func (r *FlightRepo) ClaimForCompletion(id string, now time.Time, outboxEvents ...*model.OutboxEvent) (ClaimedStatusTransition, bool, error) {
	var transition ClaimedStatusTransition
	var claimed bool
	ts := time.Now().UTC()

	err := r.db.Transaction(func(tx *gorm.DB) error {
		var rows []ClaimedStatusTransition
		err := tx.Raw(`
			WITH due AS (
				SELECT id, status::text AS previous_status
				FROM flights
				WHERE id = ?
				  AND deleted_at IS NULL
				  AND status = 'DEPARTED'
				  AND arrival_time <= ?
				FOR UPDATE SKIP LOCKED
			), updated AS (
				UPDATE flights AS flight
				SET status = 'COMPLETED', updated_at = ?
				FROM due
				WHERE flight.id = due.id
				RETURNING flight.*, due.previous_status
			)
			SELECT * FROM updated
		`, id, now.UTC(), ts).Scan(&rows).Error
		if err != nil {
			return err
		}
		if len(rows) == 0 {
			claimed = false
			return nil
		}
		transition = rows[0]
		claimed = true
		return insertOutboxTx(tx, ts, outboxEvents...)
	})

	return transition, claimed, err
}

func insertOutboxTx(tx *gorm.DB, now time.Time, outboxEvents ...*model.OutboxEvent) error {
	for _, evt := range outboxEvents {
		if evt == nil {
			continue
		}
		if evt.CreatedAt.IsZero() {
			evt.CreatedAt = now
		}
		if evt.NextAttemptAt.IsZero() {
			evt.NextAttemptAt = now
		}
		if evt.Status == "" {
			evt.Status = "PENDING"
		}
		if err := tx.Create(evt).Error; err != nil {
			return fmt.Errorf("create outbox event: %w", err)
		}
	}
	return nil
}

// patchBoardingOutboxPreviousStatus aligns FlightStatusChanged payload.oldStatus
// with the authoritative previous_status captured atomically by ClaimForBoarding.
func patchBoardingOutboxPreviousStatus(evt *model.OutboxEvent, previousStatus string) error {
	if evt == nil || len(evt.Payload) == 0 || previousStatus == "" {
		return nil
	}
	var envelope map[string]any
	if err := json.Unmarshal(evt.Payload, &envelope); err != nil {
		return fmt.Errorf("decode boarding outbox envelope: %w", err)
	}
	payload, ok := envelope["payload"].(map[string]any)
	if !ok || payload == nil {
		return nil
	}
	payload["oldStatus"] = previousStatus
	updated, err := json.Marshal(envelope)
	if err != nil {
		return fmt.Errorf("encode boarding outbox envelope: %w", err)
	}
	evt.Payload = updated
	return nil
}
