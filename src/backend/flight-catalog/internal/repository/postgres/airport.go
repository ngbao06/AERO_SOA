package postgres

import (
	"errors"
	"strings"

	"github.com/aero-soa/flight-catalog-service/internal/model"
	"gorm.io/gorm"
)

// AirportRepo handles data access for the airports table.
type AirportRepo struct {
	db *gorm.DB
}

func NewAirportRepo(db *gorm.DB) *AirportRepo {
	return &AirportRepo{db: db}
}

type ListAirportFilter struct {
	Keyword        string
	City           string
	Country        string
	Status         string
	IncludeDeleted bool
	Page           int
	PageSize       int
}

func (r *AirportRepo) List(f ListAirportFilter) ([]model.Airport, int64, error) {
	q := r.db.Model(&model.Airport{})

	if !f.IncludeDeleted {
		q = q.Where("deleted_at IS NULL")
	}
	if f.Keyword != "" {
		like := "%" + strings.ToLower(f.Keyword) + "%"
		q = q.Where("lower(name) LIKE ? OR lower(iata_code) LIKE ? OR lower(icao_code) LIKE ?", like, like, like)
	}
	if f.City != "" {
		q = q.Where("lower(city) = ?", strings.ToLower(f.City))
	}
	if f.Country != "" {
		q = q.Where("lower(country) = ?", strings.ToLower(f.Country))
	}
	if f.Status != "" {
		q = q.Where("status = ?", f.Status)
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var airports []model.Airport
	offset := (f.Page - 1) * f.PageSize
	err := q.Order("created_at DESC").Limit(f.PageSize).Offset(offset).Find(&airports).Error
	return airports, total, err
}

func (r *AirportRepo) GetByID(id string) (*model.Airport, error) {
	var a model.Airport
	err := r.db.Where("id = ? AND deleted_at IS NULL", id).First(&a).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &a, err
}

func (r *AirportRepo) IataExists(iataCode string) (bool, error) {
	var count int64
	err := r.db.Model(&model.Airport{}).
		Where("iata_code = ? AND deleted_at IS NULL", iataCode).
		Count(&count).Error
	return count > 0, err
}

func (r *AirportRepo) IcaoExists(icaoCode string) (bool, error) {
	var count int64
	err := r.db.Model(&model.Airport{}).
		Where("icao_code = ? AND deleted_at IS NULL", icaoCode).
		Count(&count).Error
	return count > 0, err
}

func (r *AirportRepo) Create(a *model.Airport) error {
	return r.db.Create(a).Error
}

func (r *AirportRepo) Save(a *model.Airport) error {
	return r.db.Save(a).Error
}

// SoftDelete sets deleted_at on the airport row.
func (r *AirportRepo) SoftDelete(id string) error {
	return r.db.Exec(
		"UPDATE airports SET deleted_at = now() WHERE id = ? AND deleted_at IS NULL", id,
	).Error
}

// HasActiveFlights checks whether any non-deleted flight references this airport.
func (r *AirportRepo) HasActiveFlights(id string) (bool, error) {
	var count int64
	err := r.db.Raw(
		`SELECT count(*) FROM flights
		 WHERE (departure_airport_id = ? OR arrival_airport_id = ?)
		   AND deleted_at IS NULL`,
		id, id,
	).Scan(&count).Error
	return count > 0, err
}
