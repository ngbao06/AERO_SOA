package flight

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	bookingClient "github.com/aero-soa/flight-catalog-service/internal/client/booking"
	"github.com/aero-soa/flight-catalog-service/internal/events"
	"github.com/aero-soa/flight-catalog-service/internal/events/publisher"
	"github.com/aero-soa/flight-catalog-service/internal/model"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
	"github.com/aero-soa/flight-catalog-service/internal/repository/redis"
	"github.com/google/uuid"
)

// OutboxStore defines transactional outbox lease/CAS operations required by the flight service.
type OutboxStore interface {
	ClaimPendingWithLease(ctx context.Context, limit int, workerID string, leaseTTL time.Duration) ([]model.OutboxEvent, error)
	MarkPublishedWithToken(id, claimToken string) (bool, error)
	MarkFailedWithToken(id, claimToken, errMsg string, retryDelay time.Duration) (bool, error)
}

// Service handles business rules for flights.
type Service struct {
	flightRepo   *postgres.FlightRepo
	airportRepo  *postgres.AirportRepo
	airlineRepo  *postgres.AirlineRepo
	planeRepo    *postgres.PlaneRepo
	flightCache  *redis.FlightCache
	publisher    publisher.Publisher
	outboxRepo   OutboxStore
	seatProvider bookingClient.SeatProvider
}

// SetSeatProvider assigns the Booking & Seat Service query boundary.
func (s *Service) SetSeatProvider(provider bookingClient.SeatProvider) {
	s.seatProvider = provider
}

// SetOutboxRepo assigns the Outbox store for durable event storage.
func (s *Service) SetOutboxRepo(repo OutboxStore) {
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
var ErrValidation = &serviceError{code: "VALIDATION_ERROR"}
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
	if f.Status == "DEPARTED" || f.Status == "COMPLETED" {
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

// Search retrieves public flights matching route, date, passengers, and cabin availability with Redis caching (TTL 90s).
func (s *Service) Search(
	ctx context.Context,
	departureAirport, arrivalAirport, departureDate, sort string,
	passengers int,
	cabinClass string,
	page, pageSize int,
) ([]model.Flight, int64, error) {
	trimmedDate := strings.TrimSpace(departureDate)
	if _, err := time.Parse("2006-01-02", trimmedDate); err != nil {
		return nil, 0, fmt.Errorf("%w: departureDate must be YYYY-MM-DD", ErrValidation)
	}
	normalizedCabin := strings.ToUpper(strings.TrimSpace(cabinClass))
	if normalizedCabin != "" && normalizedCabin != "ECONOMY" && normalizedCabin != "BUSINESS" {
		return nil, 0, fmt.Errorf("%w: cabinClass must be ECONOMY or BUSINESS", ErrValidation)
	}
	if passengers < 0 {
		return nil, 0, fmt.Errorf("%w: passengers must be >= 1", ErrValidation)
	}
	if passengers == 0 {
		passengers = 1
	}
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	key := s.flightCache.SearchKey(departureAirport, arrivalAirport, trimmedDate)
	if sort != "" {
		key = fmt.Sprintf("%s:s_%s", key, sort)
	}

	result, err := redis.GetOrSet(s.flightCache, ctx, key, 90*time.Second, func() (SearchCacheResult, error) {
		items, fetchErr := s.flightRepo.SearchAll(departureAirport, arrivalAirport, trimmedDate, sort)
		if fetchErr != nil {
			return SearchCacheResult{}, fetchErr
		}
		return SearchCacheResult{Items: items, Total: int64(len(items))}, nil
	})
	if err != nil {
		return nil, 0, err
	}

	candidates := result.Items
	if s.seatProvider != nil {
		filtered := make([]model.Flight, 0, len(candidates))
		for _, candidate := range candidates {
			seats, seatErr := s.seatProvider.GetSeats(ctx, candidate.ID)
			if seatErr != nil {
				continue
			}
			avail, availErr := aggregateAvailability(&candidate, seats)
			if availErr != nil {
				continue
			}
			if hasEnoughAvailability(avail, normalizedCabin, passengers) {
				filtered = append(filtered, candidate)
			}
		}
		candidates = filtered
	}

	total := int64(len(candidates))
	start := (page - 1) * pageSize
	if start >= len(candidates) {
		return []model.Flight{}, total, nil
	}
	end := start + pageSize
	if end > len(candidates) {
		end = len(candidates)
	}
	return candidates[start:end], total, nil
}

func hasEnoughAvailability(avail *AvailabilityResult, cabinClass string, passengers int) bool {
	if avail == nil {
		return false
	}
	switch cabinClass {
	case "ECONOMY":
		return avail.Economy.Available >= passengers
	case "BUSINESS":
		return avail.Business.Available >= passengers
	default:
		return avail.AvailableSeats >= passengers
	}
}

// Create validates business rules, persists the flight and its FlightCreated outbox event atomically.
func (s *Service) Create(
	flightNumber, airlineID, planeID, depAirportID, arrAirportID string,
	depTime, arrTime time.Time,
	ecoPrice, busPrice model.Money,
) (*model.Flight, error) {
	if depAirportID == arrAirportID {
		return nil, fmt.Errorf("%w: departure and arrival airports cannot be the same", ErrBusiness)
	}
	if !arrTime.After(depTime) {
		return nil, fmt.Errorf("%w: arrival time must be after departure time", ErrBusiness)
	}
	if ecoPrice.IsNegative() || busPrice.IsNegative() {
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

	seatSlots := BuildSeatMap(&model.Flight{Plane: plane})
	if len(seatSlots) == 0 {
		return nil, fmt.Errorf("%w: plane has no seats configured in cabinLayout", ErrBusiness)
	}
	seatSnapshots := make([]events.SeatSnapshot, len(seatSlots))
	for i, slot := range seatSlots {
		seatSnapshots[i] = events.SeatSnapshot{
			SeatNumber: slot.Number,
			CabinClass: slot.CabinClass,
		}
	}

	flightID := uuid.NewString()
	flight := &model.Flight{
		ID:                 flightID,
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

	createdPayload := events.FlightCreatedPayload{
		FlightID:     flightID,
		FlightNumber: flightNumber,
		PlaneID:      planeID,
		AirlineCode:  airline.Code,
		DepartureIata: depAirport.IataCode,
		ArrivalIata: arrAirport.IataCode,
		Seats:        seatSnapshots,
	}
	createdEnv, envErr := events.NewEnvelope("FlightCreated", "", flightID, createdPayload)
	if envErr != nil {
		return nil, fmt.Errorf("create FlightCreated envelope: %w", envErr)
	}

	if s.outboxRepo != nil {
		body, jsonErr := json.Marshal(createdEnv)
		if jsonErr != nil {
			return nil, fmt.Errorf("marshal FlightCreated envelope: %w", jsonErr)
		}
		outboxEvt := &model.OutboxEvent{
			EventID:    createdEnv.EventID,
			EventType:  createdEnv.EventType,
			RoutingKey: publisher.RoutingKeyFlightCreated,
			Payload:    body,
			Status:     "PENDING",
		}
		if err := s.flightRepo.CreateWithOutbox(flight, outboxEvt); err != nil {
			return nil, err
		}
		if s.publisher != nil {
			_ = s.ProcessPendingOutbox(context.Background())
		}
	} else {
		if err := s.flightRepo.Create(flight); err != nil {
			return nil, err
		}
		if s.publisher != nil {
			_ = s.publisher.PublishEvent(context.Background(), publisher.RoutingKeyFlightCreated, createdEnv)
		}
	}

	// Invalidate search cache when new flight created
	_ = s.flightCache.InvalidateAllSearch(context.Background())

	return s.flightRepo.GetByID(flight.ID)
}

// Update modifies flight departure/arrival times or base prices.
func (s *Service) Update(
	id string,
	depTime, arrTime *time.Time,
	ecoPrice, busPrice *model.Money,
) (*model.Flight, error) {
	flight, err := s.flightRepo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if flight == nil {
		return nil, nil
	}
	if flight.Status == "DEPARTED" || flight.Status == "COMPLETED" || flight.Status == "CANCELLED" {
		return nil, fmt.Errorf("%w: flight in status %s cannot be updated", ErrStatusTransition, flight.Status)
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
		if ecoPrice.IsNegative() {
			return nil, fmt.Errorf("%w: economy price cannot be negative", ErrBusiness)
		}
		flight.BasePriceEconomy = *ecoPrice
	}
	if busPrice != nil {
		if busPrice.IsNegative() {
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
	case "DEPARTED":
		valid = (nextStatus == "COMPLETED")
	}

	if !valid {
		return nil, fmt.Errorf("%w: invalid transition from %s to %s", ErrStatusTransition, current, nextStatus)
	}

	completedAt := time.Now().UTC()
	var outboxEvents []*model.OutboxEvent
	if s.outboxRepo != nil {
		var buildErr error
		outboxEvents, buildErr = buildStatusOutboxEvents(id, current, nextStatus, reason, completedAt)
		if buildErr != nil {
			return nil, buildErr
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
		if nextStatus == "COMPLETED" {
			_ = s.publisher.PublishFlightCompleted(context.Background(), id, completedAt)
		}
	}

	// Invalidate search cache
	_ = s.flightCache.InvalidateAllSearch(context.Background())

	return s.flightRepo.GetByID(id)
}

func buildStatusOutboxEvents(flightID, oldStatus, nextStatus, reason string, completedAt time.Time) ([]*model.OutboxEvent, error) {
	statusEnv, envErr := events.NewEnvelope("FlightStatusChanged", "", flightID, events.FlightStatusChangedPayload{
		FlightID:  flightID,
		OldStatus: oldStatus,
		NewStatus: nextStatus,
		Reason:    reason,
	})
	if envErr != nil {
		return nil, fmt.Errorf("create FlightStatusChanged envelope: %w", envErr)
	}
	statusBody, jsonErr := json.Marshal(statusEnv)
	if jsonErr != nil {
		return nil, fmt.Errorf("marshal FlightStatusChanged envelope: %w", jsonErr)
	}
	outboxEvents := []*model.OutboxEvent{{
		EventID:    statusEnv.EventID,
		EventType:  statusEnv.EventType,
		RoutingKey: publisher.RoutingKeyFlightStatusChanged,
		Payload:    statusBody,
		Status:     "PENDING",
	}}

	switch nextStatus {
	case "DEPARTED":
		depEnv, depErr := events.NewEnvelope("FlightDeparted", "", flightID, events.FlightDepartedPayload{
			FlightID:       flightID,
			PreviousStatus: oldStatus,
			NewStatus:      "DEPARTED",
		})
		if depErr != nil {
			return nil, fmt.Errorf("create FlightDeparted envelope: %w", depErr)
		}
		depBody, depJsonErr := json.Marshal(depEnv)
		if depJsonErr != nil {
			return nil, fmt.Errorf("marshal FlightDeparted envelope: %w", depJsonErr)
		}
		outboxEvents = append(outboxEvents, &model.OutboxEvent{
			EventID:    depEnv.EventID,
			EventType:  depEnv.EventType,
			RoutingKey: publisher.RoutingKeyFlightDeparted,
			Payload:    depBody,
			Status:     "PENDING",
		})
	case "COMPLETED":
		compEnv, compErr := events.NewEnvelope("FlightCompleted", "", flightID, events.FlightCompletedPayload{
			FlightID:    flightID,
			CompletedAt: completedAt.UTC().Format(time.RFC3339),
		})
		if compErr != nil {
			return nil, fmt.Errorf("create FlightCompleted envelope: %w", compErr)
		}
		compBody, compJsonErr := json.Marshal(compEnv)
		if compJsonErr != nil {
			return nil, fmt.Errorf("marshal FlightCompleted envelope: %w", compJsonErr)
		}
		outboxEvents = append(outboxEvents, &model.OutboxEvent{
			EventID:    compEnv.EventID,
			EventType:  compEnv.EventType,
			RoutingKey: publisher.RoutingKeyFlightCompleted,
			Payload:    compBody,
			Status:     "PENDING",
		})
	}
	return outboxEvents, nil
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

// MoveDueFlightsToCompleted transitions DEPARTED flights past arrival_time to COMPLETED and records FlightCompleted once.
func (s *Service) MoveDueFlightsToCompleted(ctx context.Context, now time.Time) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	ids, err := s.flightRepo.ListDueForCompletion(now, 100)
	if err != nil {
		return err
	}

	var transitions []postgres.ClaimedStatusTransition
	for _, id := range ids {
		if err := ctx.Err(); err != nil {
			return err
		}

		var outboxEvents []*model.OutboxEvent
		if s.outboxRepo != nil {
			var buildErr error
			outboxEvents, buildErr = buildStatusOutboxEvents(id, "DEPARTED", "COMPLETED", "Arrival time reached", now)
			if buildErr != nil {
				return buildErr
			}
		}

		transition, claimed, err := s.flightRepo.ClaimForCompletion(id, now, outboxEvents...)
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
		drainErr = s.ProcessPendingOutbox(ctx)
	} else if s.publisher != nil {
		for _, transition := range transitions {
			if err := s.publisher.PublishFlightStatusChanged(ctx, transition.Flight.ID, transition.PreviousStatus, "COMPLETED", nil, "Arrival time reached"); err != nil && drainErr == nil {
				drainErr = fmt.Errorf("publish COMPLETED transition for flight %s: %w", transition.Flight.ID, err)
			}
			if err := s.publisher.PublishFlightCompleted(ctx, transition.Flight.ID, now); err != nil && drainErr == nil {
				drainErr = fmt.Errorf("publish FlightCompleted for flight %s: %w", transition.Flight.ID, err)
			}
		}
	}

	if len(transitions) > 0 {
		_ = s.flightCache.InvalidateAllSearch(ctx)
	}
	return drainErr
}

func outboxWorkerID() string {
	host, err := os.Hostname()
	if err != nil || host == "" {
		host = "flight-catalog"
	}
	return fmt.Sprintf("%s-%d", host, os.Getpid())
}

// ProcessPendingOutbox polls all due/expired outbox records across batches and processes each independently using lease/CAS.
func (s *Service) ProcessPendingOutbox(ctx context.Context) error {
	if s.outboxRepo == nil || s.publisher == nil {
		return nil
	}

	const (
		batchLimit = 50
		maxBatches = 20
	)
	var firstErr error
	workerID := outboxWorkerID()

	for batch := 0; batch < maxBatches; batch++ {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		pending, err := s.outboxRepo.ClaimPendingWithLease(ctx, batchLimit, workerID, 30*time.Second)
		if err != nil {
			return err
		}
		if len(pending) == 0 {
			break
		}

		for _, item := range pending {
			if ctx.Err() != nil {
				return ctx.Err()
			}

			token := ""
			if item.ClaimToken != nil {
				token = *item.ClaimToken
			}

			var env events.Envelope
			if unmarshalErr := json.Unmarshal(item.Payload, &env); unmarshalErr != nil {
				_, _ = s.outboxRepo.MarkFailedWithToken(item.ID, token, fmt.Sprintf("unmarshal error: %v", unmarshalErr), 5*time.Second)
				if firstErr == nil {
					firstErr = unmarshalErr
				}
				continue
			}

			if pubErr := s.publisher.PublishEvent(ctx, item.RoutingKey, &env); pubErr != nil {
				shift := item.RetryCount
				if shift < 0 {
					shift = 0
				} else if shift > 5 {
					shift = 5
				}
				retryDelay := time.Duration(1<<shift) * 5 * time.Second
				_, _ = s.outboxRepo.MarkFailedWithToken(item.ID, token, pubErr.Error(), retryDelay)
				if firstErr == nil {
					firstErr = pubErr
				}
				continue
			}

			_, _ = s.outboxRepo.MarkPublishedWithToken(item.ID, token)
		}

		if len(pending) < batchLimit {
			break
		}
	}
	return firstErr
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
