package boarding

import (
	"context"
	"testing"
	"time"
)

type stubLifecycleMover struct {
	boardingCalled   bool
	completedCalled  bool
	outboxDrained    bool
	capturedNow      time.Time
}

func (s *stubLifecycleMover) MoveDueFlightsToBoarding(_ context.Context, now time.Time) error {
	s.boardingCalled = true
	s.capturedNow = now
	return nil
}

func (s *stubLifecycleMover) MoveDueFlightsToCompleted(_ context.Context, now time.Time) error {
	s.completedCalled = true
	s.capturedNow = now
	return nil
}

func (s *stubLifecycleMover) ProcessPendingOutbox(_ context.Context) error {
	s.outboxDrained = true
	return nil
}

func TestRunOnceRunsBoardingCompletionAndOutboxDrain(t *testing.T) {
	fixed := time.Date(2026, 11, 20, 12, 0, 0, 0, time.UTC)
	mover := &stubLifecycleMover{}

	if err := RunOnce(context.Background(), mover, func() time.Time { return fixed }); err != nil {
		t.Fatalf("RunOnce failed: %v", err)
	}
	if !mover.boardingCalled || !mover.completedCalled || !mover.outboxDrained {
		t.Fatalf("expected boarding, completion, and outbox drain to run; got %+v", mover)
	}
	if !mover.capturedNow.Equal(fixed) {
		t.Fatalf("expected UTC now=%v, got %v", fixed, mover.capturedNow)
	}
}
