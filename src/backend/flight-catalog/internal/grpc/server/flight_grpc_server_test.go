package server

import (
	"context"
	"testing"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/grpc/pb"
	"github.com/aero-soa/flight-catalog-service/internal/model"
)

type stubFlightGetter struct {
	flight *model.Flight
}

func (s *stubFlightGetter) GetForVerificationByID(id string) (*model.Flight, error) {
	return s.flight, nil
}

func (s *stubFlightGetter) GetWithPlaneByID(id string) (*model.Flight, error) {
	return s.flight, nil
}

func TestVerifyFlightStatusSupportsCompletedAndExactMoney(t *testing.T) {
	now := time.Now().UTC()
	srv := NewFlightServer(&stubFlightGetter{
		flight: &model.Flight{
			ID:                "flight-completed-1",
			Status:            "COMPLETED",
			DepartureTime:     now.Add(-3 * time.Hour),
			ArrivalTime:       now.Add(-1 * time.Hour),
			BasePriceEconomy:  model.MustMoney("1250000.05"),
			BasePriceBusiness: model.MustMoney("3500000.99"),
		},
	})

	resp, err := srv.VerifyFlightStatus(context.Background(), &pb.VerifyFlightStatusRequest{
		FlightId: "flight-completed-1",
	})
	if err != nil {
		t.Fatalf("VerifyFlightStatus failed: %v", err)
	}
	if resp.GetStatus() != pb.FlightStatus_COMPLETED {
		t.Fatalf("expected COMPLETED enum, got %v", resp.GetStatus())
	}
	if resp.GetBasePriceEconomy().GetAmount() != "1250000.05" || resp.GetBasePriceBusiness().GetAmount() != "3500000.99" {
		t.Fatalf("unexpected money amounts: eco=%s bus=%s",
			resp.GetBasePriceEconomy().GetAmount(), resp.GetBasePriceBusiness().GetAmount())
	}
}
