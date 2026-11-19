package com.aerosoa.booking.service;

import com.aerosoa.booking.model.entity.SagaInstanceState;
import com.aerosoa.booking.model.repository.SagaInstanceStateRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.List;

@Slf4j
@Component
public class BookingSagaRecoveryRunner {
    private final SagaInstanceStateRepository sagaRepository;
    private final BookingSagaOrchestrator orchestrator;
    private final boolean enabled;

    public BookingSagaRecoveryRunner(
            SagaInstanceStateRepository sagaRepository,
            BookingSagaOrchestrator orchestrator,
            @Value("${booking.saga.recovery.enabled:true}") boolean enabled) {
        this.sagaRepository = sagaRepository;
        this.orchestrator = orchestrator;
        this.enabled = enabled;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void recoverOnStartup() {
        if (!enabled) {
            return;
        }
        List<SagaInstanceState> incomplete = sagaRepository.findByStateIn(BookingSagaOrchestrator.RECOVERABLE_STATES);
        if (incomplete.isEmpty()) {
            return;
        }
        int recovered = 0;
        for (SagaInstanceState saga : incomplete) {
            try {
                if (orchestrator.recoverSagaState(saga)) {
                    recovered++;
                }
            } catch (Exception ex) {
                log.warn("Saga startup recovery skipped/failed for sagaId={}: {}",
                        saga.getSagaId(), ex.getMessage(), ex);
            }
        }
        log.info("Booking Saga startup recovery scanned={} recovered={}", incomplete.size(), recovered);
    }
}
