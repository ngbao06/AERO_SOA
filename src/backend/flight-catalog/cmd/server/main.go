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

	bookingClient "github.com/aero-soa/flight-catalog-service/internal/client/booking"
	"github.com/aero-soa/flight-catalog-service/internal/config"
	airlineCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airline"
	airportCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/airport"
	flightCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/flight"
	healthCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/health"
	planeCtrl "github.com/aero-soa/flight-catalog-service/internal/controller/plane"
	"github.com/aero-soa/flight-catalog-service/internal/events/consumer"
	"github.com/aero-soa/flight-catalog-service/internal/events/publisher"
	"github.com/aero-soa/flight-catalog-service/internal/grpc/pb"
	grpcServer "github.com/aero-soa/flight-catalog-service/internal/grpc/server"
	grpcAuth "github.com/aero-soa/flight-catalog-service/internal/grpc/auth"
	"github.com/aero-soa/flight-catalog-service/internal/middleware"
	"github.com/aero-soa/flight-catalog-service/internal/repository/postgres"
	redisRepo "github.com/aero-soa/flight-catalog-service/internal/repository/redis"
	"github.com/aero-soa/flight-catalog-service/internal/router"
	airlineSvc "github.com/aero-soa/flight-catalog-service/internal/service/airline"
	airportSvc "github.com/aero-soa/flight-catalog-service/internal/service/airport"
	flightSvc "github.com/aero-soa/flight-catalog-service/internal/service/flight"
	planeSvc "github.com/aero-soa/flight-catalog-service/internal/service/plane"
	boardingWorker "github.com/aero-soa/flight-catalog-service/internal/worker/boarding"
	"github.com/gin-gonic/gin"
	"github.com/gin-gonic/gin/binding"
	"google.golang.org/grpc"
)

func main() {
	binding.EnableDecoderDisallowUnknownFields = true

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if err := config.InitDB(); err != nil {
		log.Fatalf("database init failed: %v", err)
	}

	db := config.DB

	// 1. Repositories (Tuần 2 & 3: Postgres & Redis)
	airportRepo := postgres.NewAirportRepo(db)
	airlineRepo := postgres.NewAirlineRepo(db)
	planeRepo := postgres.NewPlaneRepo(db)
	flightRepo := postgres.NewFlightRepo(db)
	outboxRepo := postgres.NewOutboxRepo(db)
	inboxRepo := postgres.NewInboxRepo(db)

	redisClient, _ := config.InitRedis()
	flightCache := redisRepo.NewFlightCache(redisClient, 90*time.Second)

	// [Tuần 5 - Saga Events & RabbitMQ]
	rabbitURL := os.Getenv("RABBITMQ_URL")
	if rabbitURL == "" {
		rabbitURL = os.Getenv("IDE_RABBITMQ_URL")
	}
	eventPublisher := publisher.NewPublisher(rabbitURL)
	defer eventPublisher.Close()
	eventConsumer := consumer.NewConsumer(rabbitURL)
	eventConsumer.SetInbox(inboxRepo)
	defer eventConsumer.Close()
	go func() {
		if err := eventConsumer.Start(ctx); err != nil && !errors.Is(err, context.Canceled) {
			log.Printf("[RabbitMQ-Consumer] stopped with error: %v", err)
		}
	}()

	// 2. Services
	airports := airportSvc.NewService(airportRepo)
	airports.SetCacheInvalidator(flightCache)
	airlines := airlineSvc.NewService(airlineRepo)
	airlines.SetCacheInvalidator(flightCache)
	planes := planeSvc.NewService(planeRepo, airlineRepo)
	planes.SetCacheInvalidator(flightCache)
	flights := flightSvc.NewService(flightRepo, airportRepo, airlineRepo, planeRepo, flightCache)
	flights.SetPublisher(eventPublisher)
	flights.SetOutboxRepo(outboxRepo)

	bookingURL := os.Getenv("BOOKING_SERVICE_URL")
	if bookingURL == "" {
		bookingURL = "http://booking-seat-service:8082"
	}
	bookingHTTPClient := &http.Client{Timeout: 3 * time.Second}
	seatClient := bookingClient.NewClient(bookingURL, bookingHTTPClient)
	flights.SetSeatProvider(seatClient)

	go boardingWorker.Run(ctx, flights, 30*time.Second)

	// 3. Controllers
	airportC := airportCtrl.NewController(airports)
	airlineC := airlineCtrl.NewController(airlines)
	planeC := planeCtrl.NewController(planes)
	flightC := flightCtrl.NewController(flights)
	healthC := healthCtrl.NewController(eventPublisher, eventConsumer)

	// 4. Gin Engine & Routing
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())

	// Đăng ký routes API
	router.Setup(r, airportC, airlineC, planeC, flightC, healthC)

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
	grpcSrv := grpc.NewServer(grpc.ChainUnaryInterceptor(
		middleware.UnaryMetricsInterceptor(),
		grpcAuth.UnaryServerInterceptor(os.Getenv("INTERNAL_SERVICE_SECRET")),
	))
	pb.RegisterFlightCatalogServiceServer(grpcSrv, grpcServer.NewFlightServer(flights))

	httpSrv := &http.Server{Addr: ":" + port, Handler: r}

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

	// Graceful cleanup of client idle connections and database/cache pools (Sprint 7 Task 3)
	if bookingHTTPClient != nil {
		bookingHTTPClient.CloseIdleConnections()
	}
	if redisClient != nil {
		if err := redisClient.Close(); err != nil {
			log.Printf("redis close: %v", err)
		}
	}
	if sqlDB, err := db.DB(); err == nil && sqlDB != nil {
		if err := sqlDB.Close(); err != nil {
			log.Printf("db close: %v", err)
		}
	}

	if runErr != nil {
		log.Fatalf("server error: %v", runErr)
	}
}
