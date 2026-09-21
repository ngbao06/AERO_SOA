package plane

import (
	"github.com/aero-soa/flight-catalog-service/internal/dto/request"
	"github.com/aero-soa/flight-catalog-service/internal/model"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
)

// Service handles business rules for planes.
type Service struct {
	repo        *postgres.PlaneRepo
	airlineRepo *postgres.AirlineRepo
}

func NewService(repo *postgres.PlaneRepo, airlineRepo *postgres.AirlineRepo) *Service {
	return &Service{repo: repo, airlineRepo: airlineRepo}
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

type serviceError struct{ code string }

func (e *serviceError) Error() string { return e.code }

func (s *Service) Create(req request.CreatePlaneRequest) (*model.Plane, error) {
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
	return p, s.repo.Save(p)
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
	return p, s.repo.Save(p)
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
	return true, false, s.repo.SoftDelete(id)
}
