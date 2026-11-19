package com.aerosoa.booking.config;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.config.SimpleRabbitListenerContainerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.retry.RejectAndDontRequeueRecoverer;
import org.springframework.amqp.rabbit.config.RetryInterceptorBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.boot.autoconfigure.amqp.SimpleRabbitListenerContainerFactoryConfigurer;

@Configuration
@EnableScheduling
public class BookingSagaMessagingConfiguration {
    public static final String EVENTS_EXCHANGE = "aero.saga.events";
    public static final String COMMANDS_EXCHANGE = "aero.saga.commands";
    public static final String DEAD_LETTER_EXCHANGE = "aero.dlx";
    public static final String EVENTS_QUEUE = "booking.saga.events.queue";
    public static final String COMMANDS_QUEUE = "booking.commands.queue";
    public static final String RELEASE_SEAT_LOCKS_ROUTING_KEY = "booking.command.release_seat_locks";

    @Bean
    public TopicExchange aeroEventsExchange() {
        return new TopicExchange(EVENTS_EXCHANGE, true, false);
    }

    @Bean
    public TopicExchange aeroCommandsExchange() {
        return new TopicExchange(COMMANDS_EXCHANGE, true, false);
    }

    @Bean
    public TopicExchange aeroDeadLetterExchange() {
        return new TopicExchange(DEAD_LETTER_EXCHANGE, true, false);
    }

    @Bean
    public Queue bookingSagaEventsQueue() {
        return QueueBuilder.durable(EVENTS_QUEUE)
                .deadLetterExchange(DEAD_LETTER_EXCHANGE)
                .deadLetterRoutingKey("dead-letter.booking")
                .build();
    }

    @Bean
    public Queue bookingCommandsQueue() {
        return QueueBuilder.durable(COMMANDS_QUEUE)
                .deadLetterExchange(DEAD_LETTER_EXCHANGE)
                .deadLetterRoutingKey("dead-letter.booking")
                .build();
    }

    @Bean
    public Binding bookingReleaseSeatLocksBinding(@Qualifier("bookingCommandsQueue") Queue queue,
                                                  @Qualifier("aeroCommandsExchange") TopicExchange exchange) {
        return BindingBuilder.bind(queue).to(exchange).with(RELEASE_SEAT_LOCKS_ROUTING_KEY);
    }

    @Bean
    public Binding bookingPaymentEventsBinding(@Qualifier("bookingSagaEventsQueue") Queue bookingSagaEventsQueue,
                                              @Qualifier("aeroEventsExchange") TopicExchange aeroEventsExchange) {
        return BindingBuilder.bind(bookingSagaEventsQueue).to(aeroEventsExchange).with("payment.*");
    }

    @Bean
    public Binding bookingLoyaltyEventsBinding(@Qualifier("bookingSagaEventsQueue") Queue bookingSagaEventsQueue,
                                               @Qualifier("aeroEventsExchange") TopicExchange aeroEventsExchange) {
        return BindingBuilder.bind(bookingSagaEventsQueue).to(aeroEventsExchange).with("loyalty.*");
    }

    @Bean
    public Binding bookingFlightEventsBinding(@Qualifier("bookingSagaEventsQueue") Queue bookingSagaEventsQueue,
                                              @Qualifier("aeroEventsExchange") TopicExchange aeroEventsExchange) {
        return BindingBuilder.bind(bookingSagaEventsQueue).to(aeroEventsExchange).with("flight.*");
    }

    @Bean
    public Binding bookingFlightStatusChangedBinding(@Qualifier("bookingSagaEventsQueue") Queue bookingSagaEventsQueue,
                                                     @Qualifier("aeroEventsExchange") TopicExchange aeroEventsExchange) {
        return BindingBuilder.bind(bookingSagaEventsQueue).to(aeroEventsExchange).with("flight.status.changed");
    }

    @Bean
    public SimpleRabbitListenerContainerFactory bookingSagaListenerContainerFactory(
            ConnectionFactory connectionFactory, SimpleRabbitListenerContainerFactoryConfigurer configurer) {
        SimpleRabbitListenerContainerFactory factory = new SimpleRabbitListenerContainerFactory();
        configurer.configure(factory, connectionFactory);
        // AUTO acknowledges only after the transactional listener returns successfully.
        factory.setAcknowledgeMode(org.springframework.amqp.core.AcknowledgeMode.AUTO);
        factory.setBatchSize(1);
        factory.setDefaultRequeueRejected(false);
        factory.setAdviceChain(RetryInterceptorBuilder.stateless()
                .maxAttempts(4)
                .backOffOptions(500, 2.0, 5_000)
                .recoverer(new RejectAndDontRequeueRecoverer())
                .build());
        return factory;
    }
}
