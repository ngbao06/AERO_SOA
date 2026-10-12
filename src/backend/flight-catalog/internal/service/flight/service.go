package flight

import (
	"context"
	"fmt"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/model"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
	"github.com/aero-soa/flight-catalog-service/internal/repository/redis"
)

// Service handles business rules for flights.
type Service struct {
	flightRepo  *postgres.FlightRepo
	airportRepo *postgres.AirportRepo
	airlineRepo *postgres.AirlineRepo
	planeRepo   *postgres.PlaneRepo
	flightCache *redis.FlightCache
}

// NewService initializes a new flight Service with database repositories and cache.
func NewService(
	flightRepo *postgres.FlightRepo,
	airportRepo *postgres.AirportRepo,
	airlineRepo *postgres.AirlineRepo,
	planeRepo *postgres.PlaneRepo,
	flightCache *redis.FlightCache,
) *Service {
	return &Service{
		flightRepo:  flightRepo,
		airportRepo: airportRepo,
		airlineRepo: airlineRepo,
		planeRepo:   planeRepo,
		flightCache: flightCache,
	}
}

type ListResult struct {
	Items    []model.Flight
	Total    int64
	Page     int
	PageSize int
}

// SearchCacheResult wraps cache payload for search queries.
type SearchCacheResult struct {
	Items []model.Flight `json:"items"`
	Total int64          `json:"total"`
}

// List retrieves flights with pagination and filters.
func (s *Service) List(
	flightNumber, airlineID, planeID, depAirportID, arrAirportID, status, from, to string,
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
		From:               from,
		To:                 to,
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

// GetForVerificationByID serves the latency-sensitive booking gRPC path.
func (s *Service) GetForVerificationByID(id string) (*model.Flight, error) {
	return s.flightRepo.GetForVerificationByID(id)
}

// Error definitions for status codes
var ErrConflict = &serviceError{code: "RESOURCE_CONFLICT"}
var ErrBusiness = &serviceError{code: "BUSINESS_RULE_VIOLATION"}
var ErrStatusTransition = &serviceError{code: "INVALID_STATUS_TRANSITION"}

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
	if err := s.flightRepo.SoftDelete(id); err != nil {
		return true, false, err
	}
	_ = s.flightCache.InvalidateAllSearch(context.Background())
	return true, false, nil
}

// Search retrieves public flights matching date and route with Redis caching (TTL 60-120s).
func (s *Service) Search(ctx context.Context, departureAirport, arrivalAirport, departureDate, sort string, page, pageSize int) ([]model.Flight, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	key := s.flightCache.SearchKey(departureAirport, arrivalAirport, departureDate)
	if sort != "" {
		key = fmt.Sprintf("%s:s_%s", key, sort)
	}
	if page > 1 || pageSize != 20 {
		key = fmt.Sprintf("%s:p%d:s%d", key, page, pageSize)
	}

	result, err := redis.GetOrSet(s.flightCache, ctx, key, 90*time.Second, func() (SearchCacheResult, error) {
		items, total, fetchErr := s.flightRepo.Search(departureAirport, arrivalAirport, departureDate, sort, page, pageSize)
		if fetchErr != nil {
			return SearchCacheResult{}, fetchErr
		}
		return SearchCacheResult{Items: items, Total: total}, nil
	})
	if err != nil {
		return nil, 0, err
	}

	return result.Items, result.Total, nil
}

// Create validates business rules and creates a new scheduled flight.
func (s *Service) Create(
	flightNumber, airlineID, planeID, depAirportID, arrAirportID string,
	depTime, arrTime time.Time,
	ecoPrice, busPrice float64,
) (*model.Flight, error) {
	if depAirportID == arrAirportID {
		return nil, fmt.Errorf("%w: departure and arrival airports cannot be the same", ErrBusiness)
	}
	if !arrTime.After(depTime) {
		return nil, fmt.Errorf("%w: arrival time must be after departure time", ErrBusiness)
	}
	if ecoPrice < 0 || busPrice < 0 {
		return nil, fmt.Errorf("%w: base prices cannot be negative", ErrBusiness)
	}

	exists, err := s.flightRepo.FlightNumberExists(flightNumber)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, fmt.Errorf("%w: flight number already exists", ErrConflict)
	}

	depAirport, err := s.airportRepo.GetByID(depAirportID)
	if err != nil {
		return nil, err
	}
	if depAirport == nil || depAirport.Status != "ACTIVE" {
		return nil, fmt.Errorf("%w: departure airport is not active or does not exist", ErrBusiness)
	}

	arrAirport, err := s.airportRepo.GetByID(arrAirportID)
	if err != nil {
		return nil, err
	}
	if arrAirport == nil || arrAirport.Status != "ACTIVE" {
		return nil, fmt.Errorf("%w: arrival airport is not active or does not exist", ErrBusiness)
	}

	airline, err := s.airlineRepo.GetByID(airlineID)
	if err != nil {
		return nil, err
	}
	if airline == nil || airline.Status != "ACTIVE" {
		return nil, fmt.Errorf("%w: airline is not active or does not exist", ErrBusiness)
	}

	plane, err := s.planeRepo.GetByID(planeID)
	if err != nil {
		return nil, err
	}
	if plane == nil || plane.Status != "ACTIVE" {
		return nil, fmt.Errorf("%w: plane is not active or does not exist", ErrBusiness)
	}
	if plane.AirlineID != airlineID {
		return nil, fmt.Errorf("%w: plane does not belong to the specified airline", ErrBusiness)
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

	// Invalidate search cache when new flight created
	_ = s.flightCache.InvalidateAllSearch(context.Background())

	return s.flightRepo.GetByID(flight.ID)
}

// Update modifies flight departure/arrival times or base prices.
func (s *Service) Update(
	id string,
	depTime, arrTime *time.Time,
	ecoPrice, busPrice *float64,
) (*model.Flight, error) {
	flight, err := s.flightRepo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if flight == nil {
		return nil, nil
	}
	if flight.Status == "DEPARTED" {
		return nil, fmt.Errorf("%w: departed flight cannot be updated", ErrStatusTransition)
	}

	if depTime != nil && arrTime != nil {
		if !arrTime.After(*depTime) {
			return nil, fmt.Errorf("%w: arrival time must be after departure time", ErrBusiness)
		}
		flight.DepartureTime = *depTime
		flight.ArrivalTime = *arrTime
	} else if depTime != nil {
		if !flight.ArrivalTime.After(*depTime) {
			return nil, fmt.Errorf("%w: arrival time must be after departure time", ErrBusiness)
		}
		flight.DepartureTime = *depTime
	} else if arrTime != nil {
		if !arrTime.After(flight.DepartureTime) {
			return nil, fmt.Errorf("%w: arrival time must be after departure time", ErrBusiness)
		}
		flight.ArrivalTime = *arrTime
	}

	if ecoPrice != nil {
		if *ecoPrice < 0 {
			return nil, fmt.Errorf("%w: economy price cannot be negative", ErrBusiness)
		}
		flight.BasePriceEconomy = *ecoPrice
	}
	if busPrice != nil {
		if *busPrice < 0 {
			return nil, fmt.Errorf("%w: business price cannot be negative", ErrBusiness)
		}
		flight.BasePriceBusiness = *busPrice
	}

	if err := s.flightRepo.Save(flight); err != nil {
		return nil, err
	}

	// Invalidate search cache
	_ = s.flightCache.InvalidateAllSearch(context.Background())

	return s.flightRepo.GetByID(flight.ID)
}

// UpdateStatus performs validated state transitions and triggers cache invalidation.
func (s *Service) UpdateStatus(id, nextStatus, reason string) (*model.Flight, error) {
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

	// State transition validation (APIs.md section 4.2.4)
	valid := false
	switch current {
	case "SCHEDULED":
		valid = (nextStatus == "DELAYED" || nextStatus == "BOARDING" || nextStatus == "CANCELLED")
	case "DELAYED":
		valid = (nextStatus == "BOARDING" || nextStatus == "CANCELLED")
	case "BOARDING":
		valid = (nextStatus == "DEPARTED" || nextStatus == "CANCELLED")
	}

	if !valid {
		return nil, fmt.Errorf("%w: invalid transition from %s to %s", ErrStatusTransition, current, nextStatus)
	}

	if err := s.flightRepo.UpdateStatus(id, nextStatus); err != nil {
		return nil, err
	}

	// NOTE: [Tuần 5 - Saga Orchestration & RabbitMQ] Emit FlightDeparted event when nextStatus == "DEPARTED"

	// Invalidate search cache
	_ = s.flightCache.InvalidateAllSearch(context.Background())

	flight.Status = nextStatus
	return flight, nil
}

// SeatSlot is one seat in the generated layout of a flight.
type SeatSlot struct {
	Number     string
	CabinClass string // "BUSINESS" or "ECONOMY"
}

// SeatCounts splits the plane capacity into 20% business / 80% economy (180 seats when capacity is unknown).
func SeatCounts(f *model.Flight) (business, economy int) {
	maxSeats := 180
	if f.Plane != nil && f.Plane.MaxSeats > 0 {
		maxSeats = f.Plane.MaxSeats
	}
	economy = int(float64(maxSeats) * 0.8)
	return maxSeats - economy, economy
}

// BuildSeatMap lays out business rows of 4 (A C D G), then economy rows of 6 (A-F); the last row of a cabin may be partial.
func BuildSeatMap(f *model.Flight) []SeatSlot {
	business, economy := SeatCounts(f)
	seats := make([]SeatSlot, 0, business+economy)
	row := 1
	add := func(count int, cols []string, cabin string) {
		for i := 0; i < count; i++ {
			seats = append(seats, SeatSlot{Number: fmt.Sprintf("%d%s", row, cols[i%len(cols)]), CabinClass: cabin})
			if i%len(cols) == len(cols)-1 || i == count-1 {
				row++
			}
		}
	}
	add(business, []string{"A", "C", "D", "G"}, "BUSINESS")
	add(economy, []string{"A", "B", "C", "D", "E", "F"}, "ECONOMY")
	return seats
}
