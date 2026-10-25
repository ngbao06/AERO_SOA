package com.aerosoa.booking.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@OpenAPIDefinition(
        info = @Info(
                title = "AERO Booking & Seat API",
                version = "1.0.0",
                description = "Booking, seat lock, and ticket endpoints. Authenticate through the API Gateway."
        )
)
@SecurityScheme(
        name = "bearerAuth",
        type = SecuritySchemeType.HTTP,
        scheme = "bearer",
        bearerFormat = "JWT"
)
public class OpenApiConfiguration {

    @Bean
    OpenApiCustomizer hideGatewayInjectedIdentityHeaders() {
        return openApi -> openApi.getPaths().values().forEach(pathItem ->
                pathItem.readOperations().forEach(operation -> {
                    if (operation.getParameters() != null) {
                        operation.getParameters().removeIf(parameter ->
                                "X-User-Id".equalsIgnoreCase(parameter.getName())
                                        || "X-User-Role".equalsIgnoreCase(parameter.getName())
                                        || "X-User-Roles".equalsIgnoreCase(parameter.getName()));
                    }
                })
        );
    }
}
