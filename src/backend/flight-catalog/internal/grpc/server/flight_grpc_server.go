package server

import (
	"context"
	"log"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/grpc/pb"
	"github.com/aero-soa/flight-catalog-service/internal/model"
	flightSvc "github.com/aero-soa/flight-catalog-service/internal/service/flight"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// pb is generated from shared/contracts/flight_contract.proto (protoc + protoc-gen-go + protoc-gen-go-grpc):
// protoc -I ../../../shared/contracts --go_out=internal/grpc/pb --go_opt=paths=source_relative --go_opt="Mflight_contract.proto=github.com/aero-soa/flight-catalog-service/internal/grpc/pb;pb" --go-grpc_out=internal/grpc/pb --go-grpc_opt=paths=source_relative --go-grpc_opt="Mflight_contract.proto=github.com/aero-soa/flight-catalog-service/internal/grpc/pb;pb" flight_contract.proto

// flightGetter is the part of the flight service this server needs.
type flightGetter interface {
	GetForVerificationByID(id string) (*model.Flight, error)
	GetWithPlaneByID(id string) (*model.Flight, error)
}

type FlightServer struct {
	pb.UnimplementedFlightCatalogServiceServer
	flights flightGetter
}

func NewFlightServer(flights flightGetter) *FlightServer {
	return &FlightServer{flights: flights}
}

func (s *FlightServer) VerifyFlightStatus(ctx context.Context, req *pb.VerifyFlightStatusRequest) (*pb.VerifyFlightStatusResponse, error) {
	flight, err := s.getFlight(req.GetFlightId())
	if err != nil {
		return nil, err
	}

	var pbStatus pb.FlightStatus
	switch flight.Status {
	case "SCHEDULED":
		pbStatus = pb.FlightStatus_SCHEDULED
	case "DELAYED":
		pbStatus = pb.FlightStatus_DELAYED
	case "BOARDING":
		pbStatus = pb.FlightStatus_BOARDING
	case "DEPARTED":
		pbStatus = pb.FlightStatus_DEPARTED
	case "COMPLETED":
		pbStatus = pb.FlightStatus_COMPLETED
	case "CANCELLED":
		pbStatus = pb.FlightStatus_CANCELLED
	default:
		pbStatus = pb.FlightStatus_FLIGHT_STATUS_UNSPECIFIED
	}

	return &pb.VerifyFlightStatusResponse{
		FlightId:          flight.ID,
		Status:            pbStatus,
		DepartureTime:     flight.DepartureTime.UTC().Format(time.RFC3339),
		ArrivalTime:       flight.ArrivalTime.UTC().Format(time.RFC3339),
		BasePriceEconomy:  vnd(flight.BasePriceEconomy),
		BasePriceBusiness: vnd(flight.BasePriceBusiness),
	}, nil
}

// GetFlightSeats returns the seat layout; seat_id stays empty because seat records (UUIDs) are owned by Booking & Seat Service.
func (s *FlightServer) GetFlightSeats(ctx context.Context, req *pb.GetFlightSeatsRequest) (*pb.GetFlightSeatsResponse, error) {
	flight, err := s.getFlightWithPlane(req.GetFlightId())
	if err != nil {
		return nil, err
	}

	slots := flightSvc.BuildSeatMap(flight)
	seats := make([]*pb.SeatInfo, 0, len(slots))
	for _, slot := range slots {
		cabin, price := pb.CabinClass_CABIN_CLASS_ECONOMY, flight.BasePriceEconomy
		if slot.CabinClass == "BUSINESS" {
			cabin, price = pb.CabinClass_CABIN_CLASS_BUSINESS, flight.BasePriceBusiness
		}
		seats = append(seats, &pb.SeatInfo{
			SeatNumber: slot.Number,
			CabinClass: cabin,
			BasePrice:  vnd(price),
		})
	}

	return &pb.GetFlightSeatsResponse{
		FlightId: flight.ID,
		Seats:    seats,
	}, nil
}

// getFlight validates the id and maps lookup results to gRPC status codes.
func (s *FlightServer) getFlight(id string) (*model.Flight, error) {
	if id == "" {
		return nil, status.Error(codes.InvalidArgument, "flight_id is required")
	}
	flight, err := s.flights.GetForVerificationByID(id)
	if err != nil {
		log.Printf("[gRPC] get flight %s failed: %v", id, err)
		return nil, status.Error(codes.Internal, "internal error")
	}
	if flight == nil {
		return nil, status.Errorf(codes.NotFound, "flight with id %s not found", id)
	}
	return flight, nil
}

// getFlightWithPlane loads the flight together with its plane cabin layout, which is
// the only authoritative source for the seat map.
func (s *FlightServer) getFlightWithPlane(id string) (*model.Flight, error) {
	if id == "" {
		return nil, status.Error(codes.InvalidArgument, "flight_id is required")
	}
	flight, err := s.flights.GetWithPlaneByID(id)
	if err != nil {
		log.Printf("[gRPC] get flight %s with plane failed: %v", id, err)
		return nil, status.Error(codes.Internal, "internal error")
	}
	if flight == nil {
		return nil, status.Errorf(codes.NotFound, "flight with id %s not found", id)
	}
	return flight, nil
}

func vnd(amount model.Money) *pb.Money {
	return &pb.Money{Amount: amount.String(), Currency: "VND"}
}
