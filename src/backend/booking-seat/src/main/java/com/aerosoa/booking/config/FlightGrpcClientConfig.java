package com.aerosoa.booking.config;

import io.grpc.ManagedChannel;
import io.grpc.Metadata;
import io.grpc.netty.shaded.io.grpc.netty.NettyChannelBuilder;
import io.grpc.stub.MetadataUtils;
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

    @Value("${grpc.client.flight-catalog.internal-secret}")
    private String internalSecret;

    @Bean(destroyMethod = "shutdown")
    public ManagedChannel flightCatalogChannel() {
        return NettyChannelBuilder.forAddress(host, port)
                .usePlaintext()
                .intercept(MetadataUtils.newAttachHeadersInterceptor(serviceCredentials()))
                .keepAliveTime(30, TimeUnit.SECONDS)
                .keepAliveTimeout(10, TimeUnit.SECONDS)
                .keepAliveWithoutCalls(true)
                .build();
    }

    private Metadata serviceCredentials() {
        Metadata headers = new Metadata();
        headers.put(Metadata.Key.of("x-internal-service", Metadata.ASCII_STRING_MARSHALLER), "booking-seat-service");
        headers.put(Metadata.Key.of("x-internal-secret", Metadata.ASCII_STRING_MARSHALLER), internalSecret);
        return headers;
    }
}
