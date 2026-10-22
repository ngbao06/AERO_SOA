package boarding

import (
	"context"
	"log"
	"time"
)

type dueFlightMover interface {
	MoveDueFlightsToBoarding(ctx context.Context, now time.Time) error
}

// RunOnce performs one deterministic boarding transition scan.
func RunOnce(ctx context.Context, mover dueFlightMover, now func() time.Time) error {
	return mover.MoveDueFlightsToBoarding(ctx, now().UTC())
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
