package airport

import (
	"strings"

	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	"github.com/aero-soa/flight-catalog-service/internal/model"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
)

// Service handles business rules for airports.
type Service struct {
	repo *postgres.AirportRepo
}

func NewService(repo *postgres.AirportRepo) *Service {
	return &Service{repo: repo}
}

type ListResult struct {
	Items      []model.Airport
	Total      int64
	Page       int
	PageSize   int
}

func (s *Service) List(keyword, city, country, status string, includeDeleted bool, page, pageSize int) (ListResult, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	items, total, err := s.repo.List(postgres.ListAirportFilter{
		Keyword:        keyword,
		City:           city,
		Country:        country,
		Status:         status,
		IncludeDeleted: includeDeleted,
		Page:           page,
		PageSize:       pageSize,
	})
	return ListResult{Items: items, Total: total, Page: page, PageSize: pageSize}, err
}

func (s *Service) GetByID(id string) (*model.Airport, error) {
	return s.repo.GetByID(id)
}

// ErrConflict signals a 409; ErrBusiness signals a 422.
var ErrConflict = &serviceError{code: "RESOURCE_CONFLICT"}
var ErrBusiness = &serviceError{code: "BUSINESS_RULE_VIOLATION"}

type serviceError struct{ code string }

func (e *serviceError) Error() string { return e.code }

func (s *Service) Create(req request.CreateAirportRequest) (*model.Airport, error) {
	iata := strings.ToUpper(req.IataCode)
	icao := strings.ToUpper(req.IcaoCode)

	if ok, err := s.repo.IataExists(iata); err != nil {
		return nil, err
	} else if ok {
		return nil, ErrConflict
	}
	if ok, err := s.repo.IcaoExists(icao); err != nil {
		return nil, err
	} else if ok {
		return nil, ErrConflict
	}

	a := &model.Airport{
		IataCode: iata,
		IcaoCode: icao,
		Name:     req.Name,
		City:     req.City,
		Country:  req.Country,
		Timezone: req.Timezone,
		Status:   "ACTIVE",
	}
	return a, s.repo.Create(a)
}

func (s *Service) Update(id string, req request.UpdateAirportRequest) (*model.Airport, error) {
	a, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if a == nil {
		return nil, nil
	}

	a.Name = req.Name
	a.City = req.City
	a.Country = req.Country
	a.Timezone = req.Timezone
	return a, s.repo.Save(a)
}

func (s *Service) UpdateStatus(id string, req request.UpdateAirportStatusRequest) (*model.Airport, error) {
	a, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if a == nil {
		return nil, nil
	}
	a.Status = req.Status
	return a, s.repo.Save(a)
}

func (s *Service) Delete(id string) (found bool, conflict bool, err error) {
	a, err := s.repo.GetByID(id)
	if err != nil {
		return false, false, err
	}
	if a == nil {
		return false, false, nil
	}
	hasFlights, err := s.repo.HasActiveFlights(id)
	if err != nil {
		return true, false, err
	}
	if hasFlights {
		return true, true, nil
	}
	return true, false, s.repo.SoftDelete(id)
}
