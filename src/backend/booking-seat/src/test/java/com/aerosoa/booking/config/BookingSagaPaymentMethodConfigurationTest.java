package com.aerosoa.booking.config;

import com.aerosoa.booking.client.FlightCatalogGrpcClient;
import com.aerosoa.booking.model.enums.PaymentMethod;
import com.aerosoa.booking.model.repository.BookingInboxRepository;
import com.aerosoa.booking.model.repository.BookingOutboxRepository;
import com.aerosoa.booking.model.repository.BookingRepository;
import com.aerosoa.booking.model.repository.SagaInstanceStateRepository;
import com.aerosoa.booking.model.repository.SeatRepository;
import com.aerosoa.booking.model.repository.TicketRepository;
import com.aerosoa.booking.service.BookingSagaOrchestrator;
import com.aerosoa.booking.service.SeatLockManager;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.context.PropertyPlaceholderAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.PropertiesPropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Objects;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class BookingSagaPaymentMethodConfigurationTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withInitializer(context -> {
                var sources = context.getEnvironment().getPropertySources();
                // Exercise the real YAML without inheriting the developer's payment setting.
                sources.remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
                sources.remove(StandardEnvironment.SYSTEM_PROPERTIES_PROPERTY_SOURCE_NAME);
                YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
                yaml.setResources(new ClassPathResource("application.yml"));
                sources.addLast(new PropertiesPropertySource("application.yml",
                        Objects.requireNonNull(yaml.getObject())));
            })
            .withConfiguration(AutoConfigurations.of(PropertyPlaceholderAutoConfiguration.class))
            .withUserConfiguration(BookingSagaOrchestrator.class)
            .withBean(BookingRepository.class, () -> mock(BookingRepository.class))
            .withBean(SeatRepository.class, () -> mock(SeatRepository.class))
            .withBean(TicketRepository.class, () -> mock(TicketRepository.class))
            .withBean(SagaInstanceStateRepository.class, () -> mock(SagaInstanceStateRepository.class))
            .withBean(BookingOutboxRepository.class, () -> mock(BookingOutboxRepository.class))
            .withBean(BookingInboxRepository.class, () -> mock(BookingInboxRepository.class))
            .withBean(SeatLockManager.class, () -> mock(SeatLockManager.class))
            .withBean(TicketQrCodeService.class, () -> mock(TicketQrCodeService.class))
            .withBean(FlightCatalogGrpcClient.class, () -> mock(FlightCatalogGrpcClient.class))
            .withBean(ObjectMapper.class, ObjectMapper::new);

    @ParameterizedTest
    @EnumSource(PaymentMethod.class)
    void bindsEachSupportedPaymentMethodFromEnvironmentSetting(PaymentMethod method) {
        contextRunner.withPropertyValues("BOOKING_SAGA_PAYMENT_METHOD=" + method.name())
                .run(context -> {
                    assertThat(context).hasNotFailed().hasSingleBean(BookingSagaOrchestrator.class);
                    assertThat(ReflectionTestUtils.getField(
                            context.getBean(BookingSagaOrchestrator.class), "configuredPaymentMethod"))
                            .isEqualTo(method);
                });
    }

    @Test
    void missingPaymentMethodPreventsStartup() {
        contextRunner.run(context -> {
            assertThat(context).hasFailed();
            assertThat(context.getStartupFailure())
                    .hasStackTraceContaining("BOOKING_SAGA_PAYMENT_METHOD");
        });
    }

    @Test
    void emptyPaymentMethodPreventsStartup() {
        contextRunner.withPropertyValues("BOOKING_SAGA_PAYMENT_METHOD=")
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasStackTraceContaining("booking.saga.payment-method");
                });
    }

    @Test
    void unsupportedPaymentMethodPreventsStartup() {
        contextRunner.withPropertyValues("BOOKING_SAGA_PAYMENT_METHOD=UNSUPPORTED")
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasStackTraceContaining("Failed to convert")
                            .hasStackTraceContaining(PaymentMethod.class.getName());
                });
    }
}
