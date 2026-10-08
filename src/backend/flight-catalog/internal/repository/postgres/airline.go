package postgres

import (
	"errors"
	"strings"

	"github.com/aero-soa/flight-catalog-service/internal/model"
	"gorm.io/gorm"
)

// AirlineRepo handles data access for the airlines table.
type AirlineRepo struct {
	db *gorm.DB
}

func NewAirlineRepo(db *gorm.DB) *AirlineRepo {
	return &AirlineRepo{db: db}
}

type ListAirlineFilter struct {
	Keyword        string
	Country        string
	Status         string
	IncludeDeleted bool
	Page           int
	PageSize       int
}

func (r *AirlineRepo) List(f ListAirlineFilter) ([]model.Airline, int64, error) {
	q := r.db.Model(&model.Airline{})

	if !f.IncludeDeleted {
		q = q.Where("deleted_at IS NULL")
	}
	if f.Keyword != "" {
		like := "%" + strings.ToLower(f.Keyword) + "%"
		q = q.Where("lower(name) LIKE ? OR lower(code) LIKE ?", like, like)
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

	var airlines []model.Airline
	offset := (f.Page - 1) * f.PageSize
	err := q.Order("created_at DESC").Limit(f.PageSize).Offset(offset).Find(&airlines).Error
	return airlines, total, err
}

func (r *AirlineRepo) GetByID(id string) (*model.Airline, error) {
	var a model.Airline
	err := r.db.Where("id = ? AND deleted_at IS NULL", id).First(&a).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &a, err
}

func (r *AirlineRepo) CodeExists(code string) (bool, error) {
	var count int64
	err := r.db.Model(&model.Airline{}).
		Where("code = ? AND deleted_at IS NULL", code).
		Count(&count).Error
	return count > 0, err
}

func (r *AirlineRepo) Create(a *model.Airline) error {
	return r.db.Create(a).Error
}

func (r *AirlineRepo) Save(a *model.Airline) error {
	return r.db.Save(a).Error
}

func (r *AirlineRepo) SoftDelete(id string) error {
	return r.db.Exec(
		"UPDATE airlines SET deleted_at = now() WHERE id = ? AND deleted_at IS NULL", id,
	).Error
}

// HasActivePlanesOrFlights checks whether any non-deleted plane or flight still references this airline.
func (r *AirlineRepo) HasActivePlanesOrFlights(id string) (bool, error) {
	var count int64
	err := r.db.Raw(
		`SELECT (SELECT count(*) FROM planes WHERE airline_id = ? AND deleted_at IS NULL) +
		        (SELECT count(*) FROM flights WHERE airline_id = ? AND deleted_at IS NULL)`,
		id, id,
	).Scan(&count).Error
	return count > 0, err
}
