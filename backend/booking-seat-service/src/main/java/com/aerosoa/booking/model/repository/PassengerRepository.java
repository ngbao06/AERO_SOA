package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Passenger;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface PassengerRepository extends JpaRepository<Passenger, UUID> {
    Optional<Passenger> findByTicketIdAndDeletedAtIsNull(UUID ticketId);
}