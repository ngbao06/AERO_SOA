package flight

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	bookingClient "github.com/aero-soa/flight-catalog-service/internal/client/booking"
	"github.com/aero-soa/flight-catalog-service/internal/events"
	"github.com/aero-soa/flight-catalog-service/internal/events/publisher"
	"github.com/aero-soa/flight-catalog-service/internal/model"
	redisRepo "github.com/aero-soa/flight-catalog-service/internal/repository/redis"
	"github.com/google/uuid"
	goredis "github.com/redis/go-redis/v9"
)

type stubSeatProviderWithConfirmedCheck struct {
	seats        []bookingClient.Seat
	seatsErr     error
	confirmed    bool
	confirmedErr error
	gotFlightID  string
}

func (s *stubSeatProviderWithConfirmedCheck) GetSeats(ctx context.Context, flightID string) ([]bookingClient.Seat, error) {
	s.gotFlightID = flightID
	return s.seats, s.seatsErr
}

func (s *stubSeatProviderWithConfirmedCheck) HasConfirmedBookings(ctx context.Context, flightID string) (bool, error) {
	s.gotFlightID = flightID
	return s.confirmed, s.confirmedErr
}

type stubSeatOnlyProvider struct {
	seats []bookingClient.Seat
	err   error
}

func (s *stubSeatOnlyProvider) GetSeats(ctx context.Context, flightID string) ([]bookingClient.Seat, error) {
	return s.seats, s.err
}

func TestHasConfirmedBookingsClientAndServiceConflictCheck(t *testing.T) {
	const expectedSecret = "test-internal-secret"

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/internal/v1/flights/flight-1/confirmed-bookings" {
			t.Fatalf("unexpected path: %s", r.URL.Path)
		}
		if r.Header.Get("X-User-Id") != "" || r.Header.Get("X-User-Roles") != "" {
			t.Fatalf("internal client must never forge user/role headers")
		}
		if r.Header.Get("X-Internal-Service") != "flight-catalog-service" ||
			r.Header.Get("X-Internal-Secret") != expectedSecret {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"success": true,
			"data": map[string]any{
				"flightId":             "flight-1",
				"hasConfirmedBookings": true,
				"confirmedCount":       1,
			},
		})
	}))
	defer server.Close()

	// Valid internal secret succeeds
	client := bookingClient.NewClientWithSecret(server.URL, expectedSecret, server.Client())
	confirmed, err := client.HasConfirmedBookings(context.Background(), "flight-1")
	if err != nil {
		t.Fatalf("HasConfirmedBookings failed: %v", err)
	}
	if !confirmed {
		t.Fatalf("expected confirmed=true")
	}

	// Missing internal secret fails closed
	noSecretClient := bookingClient.NewClientWithSecret(server.URL, "", server.Client())
	if _, err := noSecretClient.HasConfirmedBookings(context.Background(), "flight-1"); err == nil {
		t.Fatalf("expected error when internal secret is missing")
	}

	// Wrong internal secret rejected with 403 fails closed
	wrongSecretClient := bookingClient.NewClientWithSecret(server.URL, "wrong-secret", server.Client())
	if _, err := wrongSecretClient.HasConfirmedBookings(context.Background(), "flight-1"); err == nil {
		t.Fatalf("expected error when Booking rejects wrong internal secret")
	}

	svc := &Service{}
	checker := &stubSeatProviderWithConfirmedCheck{confirmed: true}
	svc.SetSeatProvider(checker)
	blocked, checkErr := svc.hasConfirmedBookings("flight-1")
	if checkErr != nil || !blocked {
		t.Fatalf("expected confirmed booking check to block deletion (blocked=%v, err=%v)", blocked, checkErr)
	}

	checker.confirmed = false
	checker.confirmedErr = errors.New("timeout")
	if _, err := svc.hasConfirmedBookings("flight-1"); !errors.Is(err, ErrSeatProviderUnavailable) {
		t.Fatalf("expected ErrSeatProviderUnavailable, got %v", err)
	}

	svc.SetSeatProvider(&stubSeatOnlyProvider{seats: []bookingClient.Seat{{SeatNumber: "1A", Status: "SOLD"}}})
	blockedBySeat, seatErr := svc.hasConfirmedBookings("flight-1")
	if seatErr != nil || !blockedBySeat {
		t.Fatalf("expected SOLD seat fallback to block deletion (blocked=%v, err=%v)", blockedBySeat, seatErr)
	}
}

type fakeOutboxRecord struct {
	event model.OutboxEvent
}

type fakeOutboxStore struct {
	records []*fakeOutboxRecord
}

func (f *fakeOutboxStore) ClaimPendingWithLease(_ context.Context, limit int, workerID string, leaseTTL time.Duration) ([]model.OutboxEvent, error) {
	now := time.Now().UTC()
	token := uuid.NewString()
	until := now.Add(leaseTTL)
	var claimed []model.OutboxEvent
	for _, rec := range f.records {
		if len(claimed) >= limit {
			break
		}
		duePending := rec.event.Status == "PENDING" && !rec.event.NextAttemptAt.After(now)
		expiredProcessing := rec.event.Status == "PROCESSING" && (rec.event.LeaseExpiresAt == nil || !rec.event.LeaseExpiresAt.After(now))
		if duePending || expiredProcessing {
			tok := token
			rec.event.Status = "PROCESSING"
			rec.event.ClaimToken = &tok
			rec.event.ClaimedBy = workerID
			rec.event.LeaseExpiresAt = &until
			claimed = append(claimed, rec.event)
		}
	}
	return claimed, nil
}

func (f *fakeOutboxStore) MarkPublishedWithToken(id, claimToken string) (bool, error) {
	for _, rec := range f.records {
		if rec.event.ID == id && rec.event.Status == "PROCESSING" && rec.event.ClaimToken != nil && *rec.event.ClaimToken == claimToken {
			now := time.Now().UTC()
			rec.event.Status = "PUBLISHED"
			rec.event.PublishedAt = &now
			rec.event.ClaimToken = nil
			rec.event.LeaseExpiresAt = nil
			return true, nil
		}
	}
	return false, nil
}

func (f *fakeOutboxStore) MarkFailedWithToken(id, claimToken, errMsg string, retryDelay time.Duration) (bool, error) {
	for _, rec := range f.records {
		if rec.event.ID == id && rec.event.Status == "PROCESSING" && rec.event.ClaimToken != nil && *rec.event.ClaimToken == claimToken {
			rec.event.RetryCount++
			rec.event.LastError = errMsg
			rec.event.NextAttemptAt = time.Now().UTC().Add(retryDelay)
			rec.event.ClaimToken = nil
			rec.event.LeaseExpiresAt = nil
			if rec.event.RetryCount >= 5 {
				rec.event.Status = "FAILED"
			} else {
				rec.event.Status = "PENDING"
			}
			return true, nil
		}
	}
	return false, nil
}

type failingFirstPublisher struct {
	*publisher.RabbitMQPublisher
	failEventID string
}

func (p *failingFirstPublisher) PublishEvent(ctx context.Context, routingKey string, env *events.Envelope) error {
	if env.EventID == p.failEventID {
		return errors.New("simulated broker failure for first item")
	}
	return p.RabbitMQPublisher.PublishEvent(ctx, routingKey, env)
}

func TestOutboxReclaimsExpiredLeaseAndProcessesBatchIndependently(t *testing.T) {
	envFail, _ := events.NewEnvelope("FlightStatusChanged", "", "f-1", events.FlightStatusChangedPayload{
		FlightID: "f-1", OldStatus: "SCHEDULED", NewStatus: "DELAYED",
	})
	envExpiredLease, _ := events.NewEnvelope("FlightCompleted", "", "f-2", events.FlightCompletedPayload{
		FlightID: "f-2", CompletedAt: "2026-11-20T12:00:00Z",
	})
	envHealthy, _ := events.NewEnvelope("FlightCreated", "", "f-3", events.FlightCreatedPayload{
		FlightID: "f-3", FlightNumber: "VN300", PlaneID: "p-1",
		Seats: []events.SeatSnapshot{{SeatNumber: "1A", CabinClass: "BUSINESS"}},
	})

	b1, _ := json.Marshal(envFail)
	b2, _ := json.Marshal(envExpiredLease)
	b3, _ := json.Marshal(envHealthy)
	expiredAt := time.Now().UTC().Add(-1 * time.Minute)
	oldToken := uuid.NewString()

	store := &fakeOutboxStore{
		records: []*fakeOutboxRecord{
			{event: model.OutboxEvent{ID: "out-1", EventID: envFail.EventID, EventType: envFail.EventType, RoutingKey: publisher.RoutingKeyFlightStatusChanged, Payload: b1, Status: "PENDING", NextAttemptAt: time.Now().UTC().Add(-time.Second)}},
			{event: model.OutboxEvent{ID: "out-2", EventID: envExpiredLease.EventID, EventType: envExpiredLease.EventType, RoutingKey: publisher.RoutingKeyFlightCompleted, Payload: b2, Status: "PROCESSING", ClaimToken: &oldToken, LeaseExpiresAt: &expiredAt}},
			{event: model.OutboxEvent{ID: "out-3", EventID: envHealthy.EventID, EventType: envHealthy.EventType, RoutingKey: publisher.RoutingKeyFlightCreated, Payload: b3, Status: "PENDING", NextAttemptAt: time.Now().UTC().Add(-time.Second)}},
		},
	}

	memPub := publisher.NewMemoryPublisher()
	svc := &Service{
		outboxRepo: store,
		publisher:  &failingFirstPublisher{RabbitMQPublisher: memPub, failEventID: envFail.EventID},
	}

	err := svc.ProcessPendingOutbox(context.Background())
	if err == nil {
		t.Fatalf("expected error from failed first item while continuing batch")
	}
	if store.records[0].event.Status != "PENDING" || store.records[0].event.RetryCount != 1 {
		t.Fatalf("expected first item to retry (PENDING, count=1), got status=%s retry=%d", store.records[0].event.Status, store.records[0].event.RetryCount)
	}
	if store.records[1].event.Status != "PUBLISHED" || store.records[2].event.Status != "PUBLISHED" {
		t.Fatalf("expected expired lease & trailing item to both publish without batch stranding; got %s, %s",
			store.records[1].event.Status, store.records[2].event.Status)
	}
	if len(memPub.GetPublishedEvents()) != 2 {
		t.Fatalf("expected 2 published events, got %d", len(memPub.GetPublishedEvents()))
	}
}

func TestSearchValidationAvailabilityAndCacheInvalidation(t *testing.T) {
	svc := &Service{}
	if _, _, err := svc.Search(context.Background(), "HAN", "SGN", "not-a-date", "", 1, "", 1, 20); !errors.Is(err, ErrValidation) {
		t.Fatalf("expected ErrValidation for invalid departureDate, got %v", err)
	}
	if _, _, err := svc.Search(context.Background(), "HAN", "SGN", "2026-11-20", "", 1, "FIRST_CLASS", 1, 20); !errors.Is(err, ErrValidation) {
		t.Fatalf("expected ErrValidation for invalid cabinClass, got %v", err)
	}
	if _, _, err := svc.Search(context.Background(), "HAN", "SGN", "2026-11-20", "", -1, "ECONOMY", 1, 20); !errors.Is(err, ErrValidation) {
		t.Fatalf("expected ErrValidation for negative passengers, got %v", err)
	}

	avail := &AvailabilityResult{
		AvailableSeats: 3,
		Economy:        CabinAvailability{Total: 4, Available: 2},
		Business:       CabinAvailability{Total: 2, Available: 1},
	}
	if !hasEnoughAvailability(avail, "ECONOMY", 2) || hasEnoughAvailability(avail, "ECONOMY", 3) {
		t.Fatalf("unexpected economy availability match")
	}
	if !hasEnoughAvailability(avail, "BUSINESS", 1) || hasEnoughAvailability(avail, "BUSINESS", 2) {
		t.Fatalf("unexpected business availability match")
	}
	if !hasEnoughAvailability(avail, "", 3) || hasEnoughAvailability(avail, "", 4) {
		t.Fatalf("unexpected combined availability match")
	}

	mr := miniredis.RunT(t)
	rdb := goredis.NewClient(&goredis.Options{Addr: mr.Addr()})
	defer rdb.Close()
	cache := redisRepo.NewFlightCache(rdb, 90*time.Second)
	key := cache.SearchKey("HAN", "SGN", "2026-11-20")
	if err := rdb.Set(context.Background(), key, `{"items":[],"total":0}`, 90*time.Second).Err(); err != nil {
		t.Fatalf("seed miniredis failed: %v", err)
	}
	if err := cache.InvalidateAllSearch(context.Background()); err != nil {
		t.Fatalf("InvalidateAllSearch failed: %v", err)
	}
	if exists, _ := rdb.Exists(context.Background(), key).Result(); exists != 0 {
		t.Fatalf("expected flight search key to be invalidated")
	}
}

func TestBuildStatusOutboxEventsForCompletedAndSeatSnapshot(t *testing.T) {
	completedAt := time.Date(2026, 11, 20, 14, 0, 0, 0, time.UTC)
	evts, err := buildStatusOutboxEvents("f-100", "DEPARTED", "COMPLETED", "Arrival time reached", completedAt)
	if err != nil {
		t.Fatalf("buildStatusOutboxEvents failed: %v", err)
	}
	if len(evts) != 2 {
		t.Fatalf("expected 2 outbox events (FlightStatusChanged + FlightCompleted), got %d", len(evts))
	}
	if evts[0].EventType != "FlightStatusChanged" || evts[1].EventType != "FlightCompleted" || evts[1].RoutingKey != publisher.RoutingKeyFlightCompleted {
		t.Fatalf("unexpected event types/routing keys: %+v, %+v", evts[0], evts[1])
	}

	flight := &model.Flight{
		Plane: &model.Plane{
			MaxSeats: 2,
			CabinLayout: model.JSONB{
				"rows": []any{
					map[string]any{"seats": []any{
						map[string]any{"number": "1A", "cabinClass": "BUSINESS"},
						map[string]any{"number": "10A", "cabinClass": "ECONOMY"},
					}},
				},
			},
		},
	}
	slots := BuildSeatMap(flight)
	if len(slots) != 2 || slots[0].Number != "1A" || slots[1].CabinClass != "ECONOMY" {
		t.Fatalf("unexpected seat map slots: %+v", slots)
	}
}
