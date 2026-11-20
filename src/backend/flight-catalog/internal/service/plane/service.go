package plane

import (
	"context"
	"fmt"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	"github.com/aero-soa/flight-catalog-service/internal/model"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
)

// SearchInvalidator clears cached flight search entries when plane metadata changes.
type SearchInvalidator interface {
	InvalidateAllSearch(ctx context.Context) error
}

// Service handles business rules for planes.
type Service struct {
	repo        *postgres.PlaneRepo
	airlineRepo *postgres.AirlineRepo
	cache       SearchInvalidator
}

func NewService(repo *postgres.PlaneRepo, airlineRepo *postgres.AirlineRepo) *Service {
	return &Service{repo: repo, airlineRepo: airlineRepo}
}

func (s *Service) SetCacheInvalidator(cache SearchInvalidator) {
	s.cache = cache
}

func (s *Service) invalidateCache() {
	if s.cache != nil {
		_ = s.cache.InvalidateAllSearch(context.Background())
	}
}

type ListResult struct {
	Items    []model.Plane
	Total    int64
	Page     int
	PageSize int
}

func (s *Service) List(airlineID, status, keyword string, includeDeleted bool, page, pageSize int) (ListResult, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	items, total, err := s.repo.List(postgres.ListPlaneFilter{
		AirlineID:      airlineID,
		Status:         status,
		Keyword:        keyword,
		IncludeDeleted: includeDeleted,
		Page:           page,
		PageSize:       pageSize,
	})
	return ListResult{Items: items, Total: total, Page: page, PageSize: pageSize}, err
}

func (s *Service) GetByID(id string) (*model.Plane, error) {
	return s.repo.GetByID(id)
}

var ErrConflict = &serviceError{code: "RESOURCE_CONFLICT"}
var ErrBusiness = &serviceError{code: "BUSINESS_RULE_VIOLATION"}
var ErrValidation = &serviceError{code: "VALIDATION_ERROR"}

type serviceError struct{ code string }

func (e *serviceError) Error() string { return e.code }

func (s *Service) Create(req request.CreatePlaneRequest) (*model.Plane, error) {
	if err := validateCabinLayout(req.CabinLayout, req.MaxSeats); err != nil {
		return nil, ErrValidation
	}
	// airline must exist and be ACTIVE
	airline, err := s.airlineRepo.GetByID(req.AirlineID)
	if err != nil {
		return nil, err
	}
	if airline == nil || airline.Status != "ACTIVE" {
		return nil, ErrBusiness
	}

	if ok, err := s.repo.RegistrationExists(req.RegistrationCode); err != nil {
		return nil, err
	} else if ok {
		return nil, ErrConflict
	}

	p := &model.Plane{
		AirlineID:        req.AirlineID,
		RegistrationCode: req.RegistrationCode,
		MaxSeats:         req.MaxSeats,
		CabinLayout:      model.JSONB(req.CabinLayout),
		Status:           "ACTIVE",
	}
	return p, s.repo.Create(p)
}

func (s *Service) Update(id string, req request.UpdatePlaneRequest) (*model.Plane, error) {
	if err := validateCabinLayout(req.CabinLayout, req.MaxSeats); err != nil {
		return nil, ErrValidation
	}
	p, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if p == nil {
		return nil, nil
	}

	// Cannot change layout if plane is already used by a flight with tickets
	hasFlights, err := s.repo.HasActiveFlights(id)
	if err != nil {
		return nil, err
	}
	if hasFlights {
		return nil, ErrConflict
	}

	// validate new airline
	airline, err := s.airlineRepo.GetByID(req.AirlineID)
	if err != nil {
		return nil, err
	}
	if airline == nil || airline.Status != "ACTIVE" {
		return nil, ErrBusiness
	}

	p.AirlineID = req.AirlineID
	p.RegistrationCode = req.RegistrationCode
	p.MaxSeats = req.MaxSeats
	p.CabinLayout = model.JSONB(req.CabinLayout)
	if err := s.repo.Save(p); err != nil {
		return nil, err
	}
	s.invalidateCache()
	return p, nil
}

func (s *Service) UpdateStatus(id string, req request.UpdatePlaneStatusRequest) (*model.Plane, error) {
	p, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if p == nil {
		return nil, nil
	}
	p.Status = req.Status
	if err := s.repo.Save(p); err != nil {
		return nil, err
	}
	s.invalidateCache()
	return p, nil
}

func (s *Service) Delete(id string) (found bool, conflict bool, err error) {
	p, err := s.repo.GetByID(id)
	if err != nil {
		return false, false, err
	}
	if p == nil {
		return false, false, nil
	}
	hasFlights, err := s.repo.HasActiveFlights(id)
	if err != nil {
		return true, false, err
	}
	if hasFlights {
		return true, true, nil
	}
	if err := s.repo.SoftDelete(id); err != nil {
		return true, false, err
	}
	s.invalidateCache()
	return true, false, nil
}

func validateCabinLayout(layout map[string]any, maxSeats int) error {
	rows, ok := layout["rows"].([]any)
	if !ok || len(rows) == 0 {
		return fmt.Errorf("cabinLayout.rows must be a non-empty array")
	}
	seen := make(map[string]struct{})
	seatCount := 0
	for _, rawRow := range rows {
		row, ok := rawRow.(map[string]any)
		if !ok {
			return fmt.Errorf("each cabin row must be an object")
		}
		seats, ok := row["seats"].([]any)
		if !ok || len(seats) == 0 {
			return fmt.Errorf("each cabin row must contain seats")
		}
		for _, rawSeat := range seats {
			seat, ok := rawSeat.(map[string]any)
			if !ok {
				return fmt.Errorf("each seat must be an object")
			}
			number, ok := seat["number"].(string)
			if !ok || number == "" {
				return fmt.Errorf("seat number is required")
			}
			if _, duplicate := seen[number]; duplicate {
				return fmt.Errorf("duplicate seat number %s", number)
			}
			seen[number] = struct{}{}
			cabinClass, ok := seat["cabinClass"].(string)
			if !ok || (cabinClass != "ECONOMY" && cabinClass != "BUSINESS") {
				return fmt.Errorf("invalid cabin class for seat %s", number)
			}
			seatCount++
		}
	}
	if seatCount != maxSeats {
		return fmt.Errorf("cabin layout contains %d seats, expected %d", seatCount, maxSeats)
	}
	return nil
}
