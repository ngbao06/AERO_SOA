package com.aerosoa.booking.config;

import io.grpc.ManagedChannel;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.TimeUnit;

/**
 * Configures the gRPC ManagedChannel for the Flight Catalog Service.
 * The channel is shared (singleton) and reused by FlightCatalogGrpcClient.
 */
@Configuration
public class FlightGrpcClientConfig {

    @Value("${grpc.client.flight-catalog.host:localhost}")
    private String host;

    @Value("${grpc.client.flight-catalog.port:50051}")
    private int port;

    @Bean(destroyMethod = "shutdown")
    public ManagedChannel flightCatalogChannel() {
        return NettyChannelBuilder.forAddress(host, port)
                .usePlaintext()
                .keepAliveTime(30, TimeUnit.SECONDS)
                .keepAliveTimeout(10, TimeUnit.SECONDS)
                .keepAliveWithoutCalls(true)
                .build();
    }
}
