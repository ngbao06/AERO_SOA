package boarding

import (
	"context"
	"log"
	"time"
)

type dueFlightMover interface {
	MoveDueFlightsToBoarding(ctx context.Context, now time.Time) error
}

type dueCompletionMover interface {
	MoveDueFlightsToCompleted(ctx context.Context, now time.Time) error
}

type outboxDrainer interface {
	ProcessPendingOutbox(ctx context.Context) error
}

// RunOnce performs boarding and completion lifecycle scans, then drains pending outbox events.
func RunOnce(ctx context.Context, mover dueFlightMover, now func() time.Time) error {
	currentTime := now().UTC()
	var firstErr error
	if err := mover.MoveDueFlightsToBoarding(ctx, currentTime); err != nil {
		firstErr = err
	}
	if completionMover, ok := mover.(dueCompletionMover); ok {
		if err := completionMover.MoveDueFlightsToCompleted(ctx, currentTime); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	if drainer, ok := mover.(outboxDrainer); ok {
		if err := drainer.ProcessPendingOutbox(ctx); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	return firstErr
}

// Run executes boarding scans until ctx is cancelled.
func Run(ctx context.Context, mover dueFlightMover, interval time.Duration) {
	if interval <= 0 {
		interval = 30 * time.Second
	}
	if err := RunOnce(ctx, mover, time.Now); err != nil && ctx.Err() == nil {
		log.Printf("[Boarding-Scheduler] scan failed: %v", err)
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := RunOnce(ctx, mover, time.Now); err != nil && ctx.Err() == nil {
				log.Printf("[Boarding-Scheduler] scan failed: %v", err)
			}
		}
	}
}
