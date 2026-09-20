package flight

import (
	"github.com/aero-soa/flight-catalog-service/internal/model"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
)

// Service handles business rules for flights.
type Service struct {
	flightRepo  *postgres.FlightRepo
	airportRepo *postgres.AirportRepo
	airlineRepo *postgres.AirlineRepo
	planeRepo   *postgres.PlaneRepo
}

// NewService initializes a new flight Service.
func NewService(
	flightRepo *postgres.FlightRepo,
	airportRepo *postgres.AirportRepo,
	airlineRepo *postgres.AirlineRepo,
	planeRepo *postgres.PlaneRepo,
) *Service {
	return &Service{
		flightRepo:  flightRepo,
		airportRepo: airportRepo,
		airlineRepo: airlineRepo,
		planeRepo:   planeRepo,
	}
}

type ListResult struct {
	Items    []model.Flight
	Total    int64
	Page     int
	PageSize int
}

// List retrieves flights with pagination and filters.
func (s *Service) List(
	flightNumber, airlineID, planeID, depAirportID, arrAirportID, status string,
	includeDeleted bool,
	page, pageSize int,
) (ListResult, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	items, total, err := s.flightRepo.List(postgres.ListFlightFilter{
		FlightNumber:       flightNumber,
		AirlineID:          airlineID,
		PlaneID:            planeID,
		DepartureAirportID: depAirportID,
		ArrivalAirportID:   arrAirportID,
		Status:             status,
		IncludeDeleted:     includeDeleted,
		Page:               page,
		PageSize:           pageSize,
	})
	return ListResult{Items: items, Total: total, Page: page, PageSize: pageSize}, err
}

// GetByID finds a single flight by ID with associations preloaded.
func (s *Service) GetByID(id string) (*model.Flight, error) {
	return s.flightRepo.GetByID(id)
}

// ErrConflict signals a 409; ErrBusiness signals a 422.
var ErrConflict = &serviceError{code: "RESOURCE_CONFLICT"}
var ErrBusiness = &serviceError{code: "BUSINESS_RULE_VIOLATION"}

type serviceError struct{ code string }

func (e *serviceError) Error() string { return e.code }

// Delete performs soft-delete on a flight.
func (s *Service) Delete(id string) (found bool, conflict bool, err error) {
	f, err := s.flightRepo.GetByID(id)
	if err != nil {
		return false, false, err
	}
	if f == nil {
		return false, false, nil
	}
	if f.Status == "DEPARTED" {
		return true, true, nil
	}
	return true, false, s.flightRepo.SoftDelete(id)
}

// NOTE: [Tuần 3 - Flight Domain] Bỏ comment khi triển khai logic Create, Search & UpdateStatus (phát sự kiện Saga/RabbitMQ)
/*
// Search retrieves public flights matching date and route.
func (s *Service) Search(departureAirport, arrivalAirport, departureDate string, page, pageSize int) ([]model.Flight, int64, error) {
	return s.flightRepo.Search(departureAirport, arrivalAirport, departureDate, page, pageSize)
}

// Create validates business rules and creates a flight.
func (s *Service) Create(flightNumber, airlineID, planeID, depAirportID, arrAirportID string, depTime, arrTime time.Time, ecoPrice, busPrice float64) (*model.Flight, error) {
	if depAirportID == arrAirportID {
		return nil, fmt.Errorf("%w: departure and arrival airports cannot be the same", ErrBusiness)
	}
	if !arrTime.After(depTime) {
		return nil, fmt.Errorf("%w: arrival time must be after departure time", ErrBusiness)
	}

	flight := &model.Flight{
		FlightNumber:       flightNumber,
		AirlineID:          airlineID,
		PlaneID:            planeID,
		DepartureAirportID: depAirportID,
		ArrivalAirportID:   arrAirportID,
		DepartureTime:      depTime,
		ArrivalTime:        arrTime,
		Status:             "SCHEDULED",
		BasePriceEconomy:   ecoPrice,
		BasePriceBusiness:  busPrice,
	}

	if err := s.flightRepo.Create(flight); err != nil {
		return nil, err
	}
	return flight, nil
}

// UpdateStatus performs state transitions and triggers saga events when DEPARTED.
func (s *Service) UpdateStatus(id, nextStatus, reason string, publisher any) (*model.Flight, error) {
	flight, err := s.flightRepo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if flight == nil {
		return nil, nil
	}

	current := flight.Status
	if current == nextStatus {
		return flight, nil
	}

	if err := s.flightRepo.UpdateStatus(id, nextStatus); err != nil {
		return nil, err
	}
	flight.Status = nextStatus
	return flight, nil
}
*/
