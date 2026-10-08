package airline

import (
	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	"github.com/aero-soa/flight-catalog-service/internal/model"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
)

// Service handles business rules for airlines.
type Service struct {
	repo *postgres.AirlineRepo
}

func NewService(repo *postgres.AirlineRepo) *Service {
	return &Service{repo: repo}
}

type ListResult struct {
	Items    []model.Airline
	Total    int64
	Page     int
	PageSize int
}

func (s *Service) List(keyword, country, status string, includeDeleted bool, page, pageSize int) (ListResult, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	items, total, err := s.repo.List(postgres.ListAirlineFilter{
		Keyword:        keyword,
		Country:        country,
		Status:         status,
		IncludeDeleted: includeDeleted,
		Page:           page,
		PageSize:       pageSize,
	})
	return ListResult{Items: items, Total: total, Page: page, PageSize: pageSize}, err
}

func (s *Service) GetByID(id string) (*model.Airline, error) {
	return s.repo.GetByID(id)
}

var ErrConflict = &serviceError{code: "RESOURCE_CONFLICT"}

type serviceError struct{ code string }

func (e *serviceError) Error() string { return e.code }

func (s *Service) Create(req request.CreateAirlineRequest) (*model.Airline, error) {
	if ok, err := s.repo.CodeExists(req.Code); err != nil {
		return nil, err
	} else if ok {
		return nil, ErrConflict
	}

	a := &model.Airline{
		Code:    req.Code,
		Name:    req.Name,
		Country: req.Country,
		Status:  "ACTIVE",
	}
	return a, s.repo.Create(a)
}

func (s *Service) Update(id string, req request.UpdateAirlineRequest) (*model.Airline, error) {
	a, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if a == nil {
		return nil, nil
	}
	a.Name = req.Name
	a.Country = req.Country
	return a, s.repo.Save(a)
}

func (s *Service) UpdateStatus(id string, req request.UpdateAirlineStatusRequest) (*model.Airline, error) {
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
	hasActiveRef, err := s.repo.HasActivePlanesOrFlights(id)
	if err != nil {
		return true, false, err
	}
	if hasActiveRef {
		return true, true, nil
	}
	return true, false, s.repo.SoftDelete(id)
}
