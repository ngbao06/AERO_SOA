package main

import (
	"context"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/aero-soa/flight-catalog-service/internal/config"
	airlineCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airline"
	airportCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airport"
	flightCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/flight"
	planeCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/plane"
	"github.com/aero-soa/flight-catalog-service/internal/grpc/pb"
	grpcServer "github.com/aero-soa/flight-catalog-service/internal/grpc/server"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
	redisRepo "github.com/aero-soa/flight-catalog-service/internal/repository/redis"
	"github.com/aero-soa/flight-catalog-service/internal/router"
	airlineSvc "github.com/aero-soa/flight-catalog-service/internal/service/airline"
	airportSvc "github.com/aero-soa/flight-catalog-service/internal/service/airport"
	flightSvc "github.com/aero-soa/flight-catalog-service/internal/service/flight"
	planeSvc "github.com/aero-soa/flight-catalog-service/internal/service/plane"
	"github.com/gin-gonic/gin"
	"github.com/gin-gonic/gin/binding"
	"google.golang.org/grpc"
	// NOTE: [Tuần 5 - Saga Orchestration & RabbitMQ] Bỏ comment khi tích hợp Message Broker
	// "github.com/aero-soa/flight-catalog-service/internal/events/consumer"
	// "github.com/aero-soa/flight-catalog-service/internal/events/publisher"
)

func main() {
	binding.EnableDecoderDisallowUnknownFields = true

	if err := config.InitDB(); err != nil {
		log.Fatalf("database init failed: %v", err)
	}

	db := config.DB

	// 1. Repositories (Tuần 2 & 3: Postgres & Redis)
	airportRepo := postgres.NewAirportRepo(db)
	airlineRepo := postgres.NewAirlineRepo(db)
	planeRepo := postgres.NewPlaneRepo(db)
	flightRepo := postgres.NewFlightRepo(db)

	redisClient, _ := config.InitRedis()
	flightCache := redisRepo.NewFlightCache(redisClient, 90*time.Second)

	// NOTE: [Tuần 5 - Saga Events]
	// eventPublisher := publisher.NewPublisher()
	// eventConsumer := consumer.NewConsumer()
	// _ = eventConsumer.Start()

	// 2. Services
	airports := airportSvc.NewService(airportRepo)
	airlines := airlineSvc.NewService(airlineRepo)
	planes := planeSvc.NewService(planeRepo, airlineRepo)
	flights := flightSvc.NewService(flightRepo, airportRepo, airlineRepo, planeRepo, flightCache)

	// 3. Controllers
	airportC := airportCtrl.NewController(airports)
	airlineC := airlineCtrl.NewController(airlines)
	planeC := planeCtrl.NewController(planes)
	flightC := flightCtrl.NewController(flights)

	// 4. Gin Engine & Routing
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())

	// Đăng ký routes API
	router.Setup(r, airportC, airlineC, planeC, flightC)

	// 5. Khởi động HTTP Server
	port := os.Getenv("FLIGHT_PORT")
	if port == "" {
		port = os.Getenv("PORT")
	}
	if port == "" {
		port = "8080"
	}

	// [Tuần 4 - gRPC Inter-Service] Khởi động gRPC Server song song
	grpcPort := os.Getenv("FLIGHT_GRPC_PORT")
	if grpcPort == "" {
		grpcPort = "50051"
	}
	grpcListener, err := net.Listen("tcp", ":"+grpcPort)
	if err != nil {
		log.Fatalf("[gRPC] failed to listen on :%s: %v", grpcPort, err)
	}
	grpcSrv := grpc.NewServer()
	pb.RegisterFlightCatalogServiceServer(grpcSrv, grpcServer.NewFlightServer(flights))

	httpSrv := &http.Server{Addr: ":" + port, Handler: r}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	errCh := make(chan error, 2)
	go func() {
		log.Printf("[gRPC] flight-catalog-service internal gRPC server listening on :%s", grpcPort)
		errCh <- grpcSrv.Serve(grpcListener)
	}()
	go func() {
		log.Printf("flight-catalog-service listening on :%s", port)
		if err := httpSrv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
	}()

	var runErr error
	select {
	case <-ctx.Done():
		log.Println("shutting down flight-catalog-service")
	case runErr = <-errCh:
		log.Printf("server error, shutting down: %v", runErr)
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := httpSrv.Shutdown(shutdownCtx); err != nil {
		log.Printf("http shutdown: %v", err)
	}
	grpcSrv.GracefulStop()
	if runErr != nil {
		log.Fatalf("server error: %v", runErr)
	}
}
