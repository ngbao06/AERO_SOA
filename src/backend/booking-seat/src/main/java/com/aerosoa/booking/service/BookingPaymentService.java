package com.aerosoa.booking.service;

import com.aerosoa.booking.client.PaymentServiceClient;
import com.aerosoa.booking.dto.response.BookingPaymentResponse;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class BookingPaymentService {
    private final BookingService bookingService;
    private final PaymentServiceClient paymentServiceClient;

    public BookingPaymentService(BookingService bookingService, PaymentServiceClient paymentServiceClient) {
        this.bookingService = bookingService;
        this.paymentServiceClient = paymentServiceClient;
    }

    public BookingPaymentResponse getPayment(UUID bookingId, UUID userId, boolean admin,
                                             String authorization, String requestId) {
        bookingService.get(bookingId, userId, admin);
        return paymentServiceClient.getPayment(bookingId, authorization, requestId);
    }
}
