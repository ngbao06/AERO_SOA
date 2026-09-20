package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.enums.BookingStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BookingRepository extends JpaRepository<Booking, UUID> {
    List<Booking> findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId);
    List<Booking> findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId, BookingStatus status);
    Optional<Booking> findByIdAndDeletedAtIsNull(UUID id);
}
