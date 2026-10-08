package com.aerosoa.booking.model.repository;

import com.aerosoa.booking.model.entity.Booking;
import com.aerosoa.booking.model.enums.BookingStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface BookingRepository extends JpaRepository<Booking, UUID> {
    List<Booking> findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId);
    List<Booking> findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId, BookingStatus status);
    Optional<Booking> findByIdAndDeletedAtIsNull(UUID id);
    Page<Booking> findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId, Pageable pageable);
    Page<Booking> findByUserIdAndStatusAndDeletedAtIsNullOrderByCreatedAtDesc(UUID userId, BookingStatus status, Pageable pageable);
}
