import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import PaymentBookingPage from './PaymentBookingPage';
import { bookingApi } from '../api/bookingApi';
import { paymentApi } from '../api/paymentApi';
import { useBookingStore } from '../stores/useBookingStore';
import { useSearchStore } from '../stores/useSearchStore';
import { useAuthStore } from '../stores/useAuthStore';

vi.mock('../api/bookingApi', () => ({
  bookingApi: {
    getBookingStatus: vi.fn(),
    getBookingById: vi.fn(),
    initiateBooking: vi.fn(),
    releaseSeatLock: vi.fn(),
  },
}));

vi.mock('../api/paymentApi', () => ({
  paymentApi: {
    createPayment: vi.fn(),
    getPaymentStatus: vi.fn(),
  },
}));

describe('PaymentBookingPage Socket.IO notifications and checkout redirect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    window.open = vi.fn();
    window.history.pushState({}, '', '/booking/payment');
    useSearchStore.setState({
      selectedFlight: {
        id: 'flight-1',
        flightNumber: 'VN123',
        basePrice: 1200000,
        departure: { iataCode: 'SGN', time: '2026-12-01T08:00:00Z' },
        arrival: { iataCode: 'HAN', time: '2026-12-01T10:10:00Z' },
      },
    });
    useAuthStore.setState({
      user: { id: 'user-1', email: 'test@example.com' },
      isAuthenticated: true,
    });
    useBookingStore.setState({
      bookingId: 'booking-target-1',
      paymentId: null,
      checkoutUrl: null,
      paymentMethod: 'MOMO',
      passengers: [{ id: 'pax-1', fullName: 'Nguyen Van A', type: 'ADULT' }],
      passengerSeats: { 'pax-1': { seatCode: '12A', seatClass: 'ECONOMY', price: 1200000 } },
    });
    bookingApi.getBookingById.mockResolvedValue({
      id: 'booking-target-1',
      status: 'PENDING_PAYMENT',
      totalAmount: 1200000,
    });
    bookingApi.getBookingStatus.mockResolvedValue({
      bookingStatus: 'PENDING_PAYMENT',
      currentStep: 'PAYMENT_PROCESSING',
    });
  });

  afterEach(() => {
    useBookingStore.getState().resetBooking();
  });

  it('ignores TicketIssued notifications for unrelated bookings and reacts only to matching bookingId or paymentId', async () => {
    bookingApi.getBookingStatus.mockResolvedValue({ bookingStatus: 'CONFIRMED' });
    render(<PaymentBookingPage />);

    await act(async () => {
      window.dispatchEvent(
        new CustomEvent('aero:notification', {
          detail: { type: 'TicketIssued', bookingId: 'other-booking-999' },
        })
      );
    });

    expect(bookingApi.getBookingStatus).not.toHaveBeenCalled();

    await act(async () => {
      window.dispatchEvent(
        new CustomEvent('aero:notification', {
          detail: { type: 'TicketIssued', bookingId: 'booking-target-1' },
        })
      );
    });

    await waitFor(() => {
      expect(bookingApi.getBookingStatus).toHaveBeenCalledWith('booking-target-1');
    });
  });

  it('creates Stripe payment session, opens PaymentQrModal without crashing, and opens Stripe checkoutUrl', async () => {
    const stripeUrl = 'https://checkout.stripe.com/c/pay/cs_test_123456';
    paymentApi.createPayment.mockResolvedValue({
      paymentId: 'pay-stripe-1',
      bookingId: 'booking-target-1',
      method: 'STRIPE',
      amount: 1200000,
      checkoutUrl: stripeUrl,
      expiresAt: new Date(Date.now() + 300000).toISOString(),
    });

    render(<PaymentBookingPage />);

    const stripeRadio = screen.getByRole('radio', { name: /Thẻ quốc tế \(Stripe Checkout\)/i });
    fireEvent.click(stripeRadio);

    const confirmBtn = screen.getByRole('button', { name: /Xác nhận thanh toán/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(paymentApi.createPayment).toHaveBeenCalledWith({
        bookingId: 'booking-target-1',
        method: 'STRIPE',
      });
    });

    expect(await screen.findByRole('button', { name: /Mở Stripe Checkout/i })).toBeInTheDocument();
    expect(window.open).toHaveBeenCalledWith(stripeUrl, '_blank', 'noopener,noreferrer');
  });

  it('creates MoMo payment session, opens PaymentQrModal, and opens MoMo payUrl', async () => {
    const momoUrl = 'https://test-payment.momo.vn/v2/gateway/pay?t=TU9NT3xURVNU';
    paymentApi.createPayment.mockResolvedValue({
      paymentId: 'pay-momo-1',
      bookingId: 'booking-target-1',
      method: 'MOMO',
      amount: 1200000,
      checkoutUrl: momoUrl,
      expiresAt: new Date(Date.now() + 300000).toISOString(),
    });

    render(<PaymentBookingPage />);

    const confirmBtn = screen.getByRole('button', { name: /Xác nhận thanh toán/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(paymentApi.createPayment).toHaveBeenCalledWith({
        bookingId: 'booking-target-1',
        method: 'MOMO',
      });
    });

    expect(await screen.findByRole('button', { name: /Mở cổng MoMo/i })).toBeInTheDocument();
    expect(window.open).toHaveBeenCalledWith(momoUrl, '_blank', 'noopener,noreferrer');
  });
});
