package postgres

import (
	"errors"
	"strings"

	"github.com/aero-soa/flight-catalog-service/internal/model"
	"gorm.io/gorm"
)

// PlaneRepo handles data access for the planes table.
type PlaneRepo struct {
	db *gorm.DB
}

func NewPlaneRepo(db *gorm.DB) *PlaneRepo {
	return &PlaneRepo{db: db}
}

type ListPlaneFilter struct {
	AirlineID      string
	Status         string
	Keyword        string
	IncludeDeleted bool
	Page           int
	PageSize       int
}

func (r *PlaneRepo) List(f ListPlaneFilter) ([]model.Plane, int64, error) {
	q := r.db.Model(&model.Plane{})

	if !f.IncludeDeleted {
		q = q.Where("deleted_at IS NULL")
	}
	if f.AirlineID != "" {
		q = q.Where("airline_id = ?", f.AirlineID)
	}
	if f.Status != "" {
		q = q.Where("status = ?", f.Status)
	}
	if f.Keyword != "" {
		like := "%" + strings.ToLower(f.Keyword) + "%"
		q = q.Where("lower(registration_code) LIKE ?", like)
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var planes []model.Plane
	offset := (f.Page - 1) * f.PageSize
	err := q.Order("created_at DESC").Limit(f.PageSize).Offset(offset).Find(&planes).Error
	return planes, total, err
}

func (r *PlaneRepo) GetByID(id string) (*model.Plane, error) {
	var p model.Plane
	err := r.db.Where("id = ? AND deleted_at IS NULL", id).First(&p).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	return &p, err
}

func (r *PlaneRepo) RegistrationExists(code string) (bool, error) {
	var count int64
	err := r.db.Model(&model.Plane{}).
		Where("registration_code = ? AND deleted_at IS NULL", code).
		Count(&count).Error
	return count > 0, err
}

func (r *PlaneRepo) Create(p *model.Plane) error {
	return r.db.Create(p).Error
}

func (r *PlaneRepo) Save(p *model.Plane) error {
	return r.db.Save(p).Error
}

func (r *PlaneRepo) SoftDelete(id string) error {
	return r.db.Exec(
		"UPDATE planes SET deleted_at = now() WHERE id = ? AND deleted_at IS NULL", id,
	).Error
}

// HasActiveFlights checks whether a non-deleted flight uses this plane.
func (r *PlaneRepo) HasActiveFlights(id string) (bool, error) {
	var count int64
	err := r.db.Raw(
		"SELECT count(*) FROM flights WHERE plane_id = ? AND deleted_at IS NULL", id,
	).Scan(&count).Error
	return count > 0, err
}
