package com.aerosoa.booking.dto;

import com.aerosoa.booking.dto.request.BookingInitiateRequest;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.boot.autoconfigure.validation.ValidationAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.PropertiesPropertySource;
import org.springframework.core.io.ClassPathResource;

import java.util.Objects;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BookingInitiateRequestContractTest {

    private static final String REQUEST = """
            {
              "flightId": "4f66e925-466a-486c-b85c-827747cd24e2",
              "seatNumbers": ["12A"],
              "passengers": [
                {
                  "fullName": "Nguyen Van A",
                  "identityDocument": "079200001234"
                }
              ]
            }
            """;

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withInitializer(context -> {
                YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
                yaml.setResources(new ClassPathResource("application.yml"));
                context.getEnvironment().getPropertySources().addFirst(
                        new PropertiesPropertySource("application.yml",
                                Objects.requireNonNull(yaml.getObject())));
            })
            .withConfiguration(AutoConfigurations.of(
                    JacksonAutoConfiguration.class, ValidationAutoConfiguration.class));

    @Test
    void acceptsAndValidatesContractRequestWithoutPaymentMethod() {
        contextRunner.run(context -> {
            assertThat(context).hasNotFailed();
            ObjectMapper mapper = context.getBean(ObjectMapper.class);
            BookingInitiateRequest request = mapper.readValue(REQUEST, BookingInitiateRequest.class);

            assertThat(request.getSeatNumbers()).containsExactly("12A");
            assertThat(request.getPassengers()).hasSize(1);
            assertThat(context.getBean(Validator.class).validate(request)).isEmpty();
        });
    }

    @Test
    void rejectsClientPaymentMethodUsingProductionJacksonConfiguration() {
        contextRunner.run(context -> {
            assertThat(context).hasNotFailed();
            ObjectMapper mapper = context.getBean(ObjectMapper.class);
            assertThat(mapper.isEnabled(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)).isTrue();
            ObjectNode request = (ObjectNode) mapper.readTree(REQUEST);
            request.put("paymentMethod", "MOMO");

            assertThatThrownBy(() -> mapper.treeToValue(request, BookingInitiateRequest.class))
                    .isInstanceOf(UnrecognizedPropertyException.class)
                    .hasMessageContaining("paymentMethod");
        });
    }
}
