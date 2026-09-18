package main

import (
	"log"
	"os"

	"github.com/aero-soa/flight-catalog-service/internal/config"
	airlineCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airline"
	airportCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airport"
	planeCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/plane"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
	"github.com/aero-soa/flight-catalog-service/internal/router"
	airlineSvc "github.com/aero-soa/flight-catalog-service/internal/service/airline"
	airportSvc "github.com/aero-soa/flight-catalog-service/internal/service/airport"
	planeSvc "github.com/aero-soa/flight-catalog-service/internal/service/plane"
	"github.com/gin-gonic/gin"

	// NOTE: [Tuần 3 - Flight Domain] Bỏ comment khi làm controller & service cho flight
	// flightCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/flight"
	// flightSvc "github.com/aero-soa/flight-catalog-service/internal/service/flight"

	// NOTE: [Tuần 4 - gRPC Inter-Service] Bỏ comment khi tích hợp gRPC server cho Booking
	// "net"
	// "google.golang.org/grpc"
	// "github.com/aero-soa/flight-catalog-service/internal/grpc/pb"
	// grpcServer "github.com/aero-soa/flight-catalog-service/internal/grpc/server"

	// NOTE: [Tuần 5 - Saga Orchestration & RabbitMQ] Bỏ comment khi tích hợp Message Broker
	// "github.com/aero-soa/flight-catalog-service/internal/events/consumer"
	// "github.com/aero-soa/flight-catalog-service/internal/events/publisher"
)

func main() {
	if err := config.InitDB(); err != nil {
		log.Fatalf("database init failed: %v", err)
	}

	db := config.DB

	// 1. Repositories (Tuần 2: Airport, Airline, Plane)
	airportRepo := postgres.NewAirportRepo(db)
	airlineRepo := postgres.NewAirlineRepo(db)
	planeRepo := postgres.NewPlaneRepo(db)

	// NOTE: [Tuần 3 - Flight Domain]
	// flightRepo := postgres.NewFlightRepo(db)

	// NOTE: [Tuần 5 - Saga Events]
	// eventPublisher := publisher.NewPublisher()
	// eventConsumer := consumer.NewConsumer()
	// _ = eventConsumer.Start()

	// 2. Services (Tuần 2: Airport, Airline, Plane)
	airports := airportSvc.NewService(airportRepo)
	airlines := airlineSvc.NewService(airlineRepo)
	planes := planeSvc.NewService(planeRepo, airlineRepo)

	// NOTE: [Tuần 3 - Flight Domain]
	// flights := flightSvc.NewService(flightRepo, airportRepo, airlineRepo, planeRepo, eventPublisher)

	// 3. Controllers (Tuần 2: Airport, Airline, Plane)
	airportC := airportCtrl.NewController(airports)
	airlineC := airlineCtrl.NewController(airlines)
	planeC := planeCtrl.NewController(planes)

	// NOTE: [Tuần 3 - Flight Domain]
	// flightC := flightCtrl.NewController(flights)

	// 4. Gin Engine & Routing
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())

	// Đăng ký routes CRUD của Tuần 2
	router.Setup(r, airportC, airlineC, planeC)

	// 5. Khởi động HTTP Server
	port := os.Getenv("FLIGHT_PORT")
	if port == "" {
		port = os.Getenv("PORT")
	}
	if port == "" {
		port = "8080"
	}

	// NOTE: [Tuần 4 - gRPC Inter-Service] Khởi động gRPC Server song song khi đến Tuần 4
	/*
		grpcPort := os.Getenv("FLIGHT_GRPC_PORT")
		if grpcPort == "" {
			grpcPort = "50051"
		}
		grpcListener, err := net.Listen("tcp", ":"+grpcPort)
		if err == nil {
			s := grpc.NewServer()
			flightGrpcSrv := grpcServer.NewFlightServer(flightRepo)
			pb.RegisterFlightCatalogServiceServer(s, flightGrpcSrv)
			go func() {
				log.Printf("[gRPC] flight-catalog-service internal gRPC server listening on :%s", grpcPort)
				_ = s.Serve(grpcListener)
			}()
		}
	*/

	log.Printf("flight-catalog-service listening on :%s", port)
	if err := r.Run(":" + port); err != nil {
		log.Fatalf("server error: %v", err)
	}
}
