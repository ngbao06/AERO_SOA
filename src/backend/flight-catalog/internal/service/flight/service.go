package flight

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	bookingClient "github.com/aero-soa/flight-catalog-service/internal/client/booking"
	"github.com/aero-soa/flight-catalog-service/internal/events"
	"github.com/aero-soa/flight-catalog-service/internal/events/publisher"
	"github.com/aero-soa/flight-catalog-service/internal/model"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
	"github.com/aero-soa/flight-catalog-service/internal/repository/redis"
)

// Service handles business rules for flights.
type Service struct {
	flightRepo   *postgres.FlightRepo
	airportRepo  *postgres.AirportRepo
	airlineRepo  *postgres.AirlineRepo
	planeRepo    *postgres.PlaneRepo
	flightCache  *redis.FlightCache
	publisher    publisher.Publisher
	outboxRepo   *postgres.OutboxRepo
	seatProvider bookingClient.SeatProvider
}

// SetSeatProvider assigns the Booking & Seat Service query boundary.
func (s *Service) SetSeatProvider(provider bookingClient.SeatProvider) {
	s.seatProvider = provider
}

// SetOutboxRepo assigns the Outbox repository for durable event storage.
func (s *Service) SetOutboxRepo(repo *postgres.OutboxRepo) {
	s.outboxRepo = repo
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

// SetPublisher assigns an event publisher for Saga and domain events
func (s *Service) SetPublisher(p publisher.Publisher) {
	s.publisher = p
}

// GetPublisher returns the assigned event publisher
func (s *Service) GetPublisher() publisher.Publisher {
	return s.publisher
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

// GetWithPlaneByID serves the seat map lookups that need the plane cabin layout.
func (s *Service) GetWithPlaneByID(id string) (*model.Flight, error) {
	return s.flightRepo.GetWithPlaneByID(id)
}

// Error definitions for status codes
var ErrConflict = &serviceError{code: "RESOURCE_CONFLICT"}
var ErrBusiness = &serviceError{code: "BUSINESS_RULE_VIOLATION"}
var ErrStatusTransition = &serviceError{code: "INVALID_STATUS_TRANSITION"}
var ErrSeatProviderUnavailable = errors.New("booking seat provider unavailable")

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
	hasConfirmed, checkErr := s.hasConfirmedBookings(id)
	if checkErr != nil {
		return true, false, checkErr
	}
	if hasConfirmed {
		return true, true, nil
	}
	if err := s.flightRepo.SoftDelete(id); err != nil {
		return true, false, err
	}
	_ = s.flightCache.InvalidateAllSearch(context.Background())
	return true, false, nil
}

func (s *Service) hasConfirmedBookings(flightID string) (bool, error) {
	if checker, ok := s.seatProvider.(bookingClient.ConfirmedBookingChecker); ok && checker != nil {
		hasConfirmed, checkErr := checker.HasConfirmedBookings(context.Background(), flightID)
		if checkErr != nil {
			return false, fmt.Errorf("%w: %w", ErrSeatProviderUnavailable, checkErr)
		}
		return hasConfirmed, nil
	}
	if s.seatProvider != nil {
		seats, seatErr := s.seatProvider.GetSeats(context.Background(), flightID)
		if seatErr != nil {
			return false, fmt.Errorf("%w: %w", ErrSeatProviderUnavailable, seatErr)
		}
		for _, seat := range seats {
			if strings.EqualFold(seat.Status, "SOLD") {
				return true, nil
			}
		}
	}
	return false, nil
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

	var outboxEvents []*model.OutboxEvent
	if s.outboxRepo != nil {
		payload := events.FlightStatusChangedPayload{
			FlightID:  id,
			OldStatus: current,
			NewStatus: nextStatus,
			Reason:    reason,
		}
		env, envErr := events.NewEnvelope("FlightStatusChanged", "", id, payload)
		if envErr != nil {
			return nil, fmt.Errorf("create FlightStatusChanged envelope: %w", envErr)
		}
		body, jsonErr := json.Marshal(env)
		if jsonErr != nil {
			return nil, fmt.Errorf("marshal FlightStatusChanged envelope: %w", jsonErr)
		}
		outboxEvents = append(outboxEvents, &model.OutboxEvent{
			EventID:    env.EventID,
			EventType:  env.EventType,
			RoutingKey: publisher.RoutingKeyFlightStatusChanged,
			Payload:    body,
			Status:     "PENDING",
		})

		if nextStatus == "DEPARTED" {
			payloadDep := events.FlightDepartedPayload{
				FlightID:       id,
				PreviousStatus: current,
				NewStatus:      "DEPARTED",
			}
			envDep, depErr := events.NewEnvelope("FlightDeparted", "", id, payloadDep)
			if depErr != nil {
				return nil, fmt.Errorf("create FlightDeparted envelope: %w", depErr)
			}
			bodyDep, depJsonErr := json.Marshal(envDep)
			if depJsonErr != nil {
				return nil, fmt.Errorf("marshal FlightDeparted envelope: %w", depJsonErr)
			}
			outboxEvents = append(outboxEvents, &model.OutboxEvent{
				EventID:    envDep.EventID,
				EventType:  envDep.EventType,
				RoutingKey: publisher.RoutingKeyFlightDeparted,
				Payload:    bodyDep,
				Status:     "PENDING",
			})
		}
	}

	// [FLT-S5-002] Atomic CAS status update AND outbox persistence in the same transaction
	updatedFlight, err := s.flightRepo.UpdateStatusWithOutbox(id, current, nextStatus, outboxEvents...)
	if err != nil {
		if errors.Is(err, postgres.ErrStatusConflict) {
			return nil, fmt.Errorf("%w: concurrent transition conflict from %s to %s", ErrStatusTransition, current, nextStatus)
		}
		return nil, err
	}
	if updatedFlight == nil {
		return nil, nil
	}

	if s.outboxRepo != nil && s.publisher != nil {
		// Drain outbox with publisher confirms
		_ = s.ProcessPendingOutbox(context.Background())
	} else if s.outboxRepo == nil && s.publisher != nil {
		// Fallback when outbox is disabled (e.g. unit tests without DB)
		_ = s.publisher.PublishFlightStatusChanged(context.Background(), id, current, nextStatus, nil, reason)
		if nextStatus == "DEPARTED" {
			_ = s.publisher.PublishFlightDeparted(context.Background(), id, current)
		}
	}

	// Invalidate search cache
	_ = s.flightCache.InvalidateAllSearch(context.Background())

	return s.flightRepo.GetByID(id)
}

// CabinAvailability describes seats availability breakdown for a cabin
type CabinAvailability struct {
	Total     int `json:"total"`
	Available int `json:"available"`
}

// AvailabilityResult wraps real-time seat availability data
type AvailabilityResult struct {
	FlightID       string            `json:"flightId"`
	FlightNumber   string            `json:"flightNumber"`
	Status         string            `json:"status"`
	TotalSeats     int               `json:"totalSeats"`
	AvailableSeats int               `json:"availableSeats"`
	Economy        CabinAvailability `json:"economy"`
	Business       CabinAvailability `json:"business"`
}

type flightGetter interface {
	GetByID(id string) (*model.Flight, error)
}

// AvailabilityService isolates the live Booking seat aggregation boundary for tests.
type AvailabilityService struct {
	flights      flightGetter
	seatProvider bookingClient.SeatProvider
}

// NewAvailabilityService builds a live availability reader without fallback data.
func NewAvailabilityService(flights flightGetter, provider bookingClient.SeatProvider) *AvailabilityService {
	return &AvailabilityService{flights: flights, seatProvider: provider}
}

// GetAvailability returns live Booking-owned seat state.
func (s *Service) GetAvailability(ctx context.Context, id string) (*AvailabilityResult, error) {
	reader := &AvailabilityService{flights: s.flightRepo, seatProvider: s.seatProvider}
	return reader.GetAvailability(ctx, id)
}

// GetAvailability returns live Booking-owned seat state and never substitutes catalog capacity.
func (s *AvailabilityService) GetAvailability(ctx context.Context, id string) (*AvailabilityResult, error) {
	flight, err := s.flights.GetByID(id)
	if err != nil {
		return nil, err
	}
	if flight == nil {
		return nil, nil
	}

	if s.seatProvider == nil {
		return nil, fmt.Errorf("%w: booking seat provider is not configured", ErrSeatProviderUnavailable)
	}

	seats, err := s.seatProvider.GetSeats(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrSeatProviderUnavailable, err)
	}
	return aggregateAvailability(flight, seats)
}

func aggregateAvailability(flight *model.Flight, seats []bookingClient.Seat) (*AvailabilityResult, error) {
	result := &AvailabilityResult{
		FlightID:     flight.ID,
		FlightNumber: flight.FlightNumber,
		Status:       flight.Status,
	}
	for _, seat := range seats {
		var cabin *CabinAvailability
		switch strings.ToUpper(seat.CabinClass) {
		case "ECONOMY":
			cabin = &result.Economy
		case "BUSINESS":
			cabin = &result.Business
		default:
			return nil, fmt.Errorf("unsupported cabin class %q for seat %s", seat.CabinClass, seat.SeatNumber)
		}
		status := strings.ToUpper(seat.Status)
		switch status {
		case "AVAILABLE", "LOCKED", "SOLD", "BLOCKED":
		default:
			return nil, fmt.Errorf("unsupported seat status %q for seat %s", seat.Status, seat.SeatNumber)
		}
		cabin.Total++
		result.TotalSeats++
		if status == "AVAILABLE" && !seat.TemporarilyLocked {
			cabin.Available++
			result.AvailableSeats++
		}
	}
	return result, nil
}

// MoveDueFlightsToBoarding advances flights whose departure time has passed.
func (s *Service) MoveDueFlightsToBoarding(ctx context.Context, now time.Time) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	ids, err := s.flightRepo.ListDueForBoarding(now, 100)
	if err != nil {
		return err
	}

	var transitions []postgres.ClaimedStatusTransition
	for _, id := range ids {
		if err := ctx.Err(); err != nil {
			return err
		}

		payload := events.FlightStatusChangedPayload{
			FlightID:  id,
			OldStatus: "SCHEDULED",
			NewStatus: "BOARDING",
			Reason:    "Departure time reached",
		}
		env, _ := events.NewEnvelope("FlightStatusChanged", "", id, payload)
		body, _ := json.Marshal(env)

		var outboxEvt *model.OutboxEvent
		if s.outboxRepo != nil {
			outboxEvt = &model.OutboxEvent{
				EventID:    env.EventID,
				EventType:  env.EventType,
				RoutingKey: publisher.RoutingKeyFlightStatusChanged,
				Payload:    body,
				Status:     "PENDING",
				CreatedAt:  time.Now().UTC(),
			}
		}

		transition, claimed, err := s.flightRepo.ClaimForBoarding(id, now, outboxEvt)
		if err != nil {
			return err
		}
		if !claimed {
			continue
		}
		transitions = append(transitions, transition)
	}

	var drainErr error
	if s.outboxRepo != nil && s.publisher != nil {
		// [FLT-S5-002] Drain outbox records created during ClaimForBoarding transactions.
		// Only the saved envelope with its canonical EventID is published, then marked PUBLISHED via CAS.
		drainErr = s.ProcessPendingOutbox(ctx)
	} else if s.publisher != nil {
		// Fallback for tests/environments without outbox repository
		for _, transition := range transitions {
			if err := s.publisher.PublishFlightStatusChanged(ctx, transition.Flight.ID, transition.PreviousStatus, "BOARDING", nil, "Departure time reached"); err != nil {
				if drainErr == nil {
					drainErr = fmt.Errorf("publish BOARDING transition for flight %s: %w", transition.Flight.ID, err)
				}
			}
		}
	}

	if len(transitions) > 0 {
		_ = s.flightCache.InvalidateAllSearch(ctx)
	}
	return drainErr
}

// ProcessPendingOutbox polls and drains un-published outbox events to RabbitMQ.
func (s *Service) ProcessPendingOutbox(ctx context.Context) error {
	if s.outboxRepo == nil || s.publisher == nil {
		return nil
	}
	// [FLT-S5-002] Atomically claim pending records with FOR UPDATE SKIP LOCKED
	pending, err := s.outboxRepo.ClaimPending(50)
	if err != nil {
		return err
	}

	for _, item := range pending {
		if ctx.Err() != nil {
			return ctx.Err()
		}

		var env events.Envelope
		if err := json.Unmarshal(item.Payload, &env); err != nil {
			_ = s.outboxRepo.MarkFailed(item.ID, fmt.Sprintf("unmarshal error: %v", err))
			continue
		}

		if err := s.publisher.PublishEvent(ctx, item.RoutingKey, &env); err != nil {
			_ = s.outboxRepo.MarkFailed(item.ID, err.Error())
			return err
		}

		_, _ = s.outboxRepo.MarkPublished(item.ID)
	}
	return nil
}

// SeatSlot is one seat in the generated layout of a flight.
type SeatSlot struct {
	Number     string
	CabinClass string // "BUSINESS" or "ECONOMY"
}

// SeatCounts derives capacity only from the plane's authoritative cabin layout.
func SeatCounts(f *model.Flight) (business, economy int) {
	if f != nil && f.Plane != nil && f.Plane.CabinLayout != nil {
		if rows, ok := f.Plane.CabinLayout["rows"].([]any); ok && len(rows) > 0 {
			for _, seat := range BuildSeatMap(f) {
				if seat.CabinClass == "BUSINESS" {
					business++
				} else if seat.CabinClass == "ECONOMY" {
					economy++
				}
			}
			return business, economy
		}
	}

	return 0, 0
}

// BuildSeatMap reads the authoritative rows/seats stored in planes.cabin_layout.
func BuildSeatMap(f *model.Flight) []SeatSlot {
	if f != nil && f.Plane != nil && f.Plane.CabinLayout != nil {
		if rows, ok := f.Plane.CabinLayout["rows"].([]any); ok && len(rows) > 0 {
			seats := make([]SeatSlot, 0, f.Plane.MaxSeats)
			for _, rawRow := range rows {
				row, ok := rawRow.(map[string]any)
				if !ok {
					continue
				}
				rawSeats, ok := row["seats"].([]any)
				if !ok {
					continue
				}
				for _, rawSeat := range rawSeats {
					seat, ok := rawSeat.(map[string]any)
					if !ok {
						continue
					}
					number, numberOK := seat["number"].(string)
					cabinClass, cabinOK := seat["cabinClass"].(string)
					if !numberOK || !cabinOK || number == "" || (cabinClass != "BUSINESS" && cabinClass != "ECONOMY") {
						continue
					}
					seats = append(seats, SeatSlot{Number: number, CabinClass: cabinClass})
				}
			}
			return seats
		}
	}

	return nil
}
