import React, { useState, useEffect, useCallback } from 'react';
import { Plane, ArrowLeft } from 'lucide-react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import PaymentMethodCard from '../components/booking/PaymentMethodCard';
import PaymentSummaryCard from '../components/booking/PaymentSummaryCard';
import PaymentQrModal from '../components/booking/PaymentQrModal';
import SeatLockCountdown from '../components/booking/SeatLockCountdown';
import { bookingApi } from '../api/bookingApi';
import { paymentApi } from '../api/paymentApi';
import { useSearchStore } from '../stores/useSearchStore';
import { useBookingStore } from '../stores/useBookingStore';
import { useAuthStore } from '../stores/useAuthStore';
import { useToastStore } from '../stores/useToastStore';
import { navigate } from '../utils/navigation';
import {
  formatPassengersForContract,
  parseExpiryMs,
} from '../components/booking/bookingFormatters';
import './PaymentBookingPage.css';

const waitMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function PaymentBookingPage() {
  const { selectedFlight } = useSearchStore();
  const {
    passengers,
    passengerSeats,
    appliedVoucher,
    bookingId,
    paymentId,
    checkoutUrl,
    paymentMethod,
    lockExpiresAt,
    setBookingSession,
    setPaymentSession,
    setBookingResult,
    setResultState,
    clearAllPassengerSeats,
  } = useBookingStore();
  const { user, isAuthenticated, openAuthModal } = useAuthStore();
  const showToast = useToastStore((state) => state.showToast);

  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activePaymentMethod, setActivePaymentMethod] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState(null);
  const [authoritativeBooking, setAuthoritativeBooking] = useState(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Reload this page automatically when the Stripe return tab signals payment success
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const triggerReload = () => {
      window.location.reload();
    };

    const handleStorage = (event) => {
      if (event.key === 'aero_stripe_payment_success' && event.newValue) {
        triggerReload();
      }
    };

    window.addEventListener('storage', handleStorage);

    let channel = null;
    try {
      if (typeof window.BroadcastChannel === 'function') {
        channel = new window.BroadcastChannel('aero_stripe_payment');
        channel.onmessage = (msg) => {
          if (msg?.data?.type === 'STRIPE_PAYMENT_SUCCESS') {
            triggerReload();
          }
        };
      }
    } catch {
      // Ignore BroadcastChannel errors
    }

    return () => {
      window.removeEventListener('storage', handleStorage);
      if (channel) channel.close();
    };
  }, []);

  const navigateToResult = useCallback(
    (statusParam, resultState, errorMsg, targetBookingId) => {
      setIsQrModalOpen(false);
      setResultState(resultState, errorMsg || null);
      const idQuery = targetBookingId ? `&bookingId=${encodeURIComponent(targetBookingId)}` : '';
      navigate(`/booking/result?status=${statusParam}${idQuery}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setResultState]
  );

  // Sync authoritative booking status & pricing when entering PaymentBookingPage with an existing bookingId
  useEffect(() => {
    if (!bookingId) return;
    let cancelled = false;

    const syncBooking = async () => {
      try {
        const bookingData = await bookingApi.getBookingById(bookingId);
        if (cancelled || !bookingData) return;

        setAuthoritativeBooking(bookingData);
        setBookingSession(bookingData);

        if (bookingData.status === 'CONFIRMED') {
          navigateToResult('success', 'SUCCESS', null, bookingId);
          return;
        }
        if (bookingData.status === 'PAYMENT_FAILED' || bookingData.status === 'CANCELLED') {
          navigateToResult(
            'failed',
            'FAILED',
            'Đơn đặt chỗ không thể thanh toán hoặc mã ưu đãi không hợp lệ. Hệ thống đã hoàn trả ghế.',
            bookingId
          );
          return;
        }
        if (bookingData.status === 'EXPIRED') {
          navigateToResult(
            'expired',
            'EXPIRED',
            'Đã hết thời gian giữ chỗ 5 phút.',
            bookingId
          );
        }
      } catch {
        // Non-fatal on mount; handled explicitly on payment creation
      }
    };

    syncBooking();
    return () => {
      cancelled = true;
    };
  }, [bookingId, setBookingSession, navigateToResult]);

  // Listen to Socket.IO notifications even while PaymentQrModal is closed
  useEffect(() => {
    if (!bookingId || typeof window === 'undefined') return undefined;

    const handleNotification = async (event) => {
      const detail = event?.detail;
      if (!detail) return;
      const matchesBooking = detail.bookingId && detail.bookingId === bookingId;
      const matchesPayment = detail.paymentId && paymentId && detail.paymentId === paymentId;
      if (matchesBooking || matchesPayment) {
        try {
          const statusRes = await bookingApi.getBookingStatus(bookingId);
          if (statusRes?.bookingStatus === 'CONFIRMED') {
            setIsQrModalOpen(false);
            showToast('Thanh toán thành công, có thể tắt trang này.', 'success', 6000);
          } else if (
            statusRes?.bookingStatus === 'PAYMENT_FAILED' ||
            statusRes?.bookingStatus === 'CANCELLED'
          ) {
            navigateToResult('failed', 'FAILED', 'Giao dịch thanh toán thất bại.', bookingId);
          } else if (statusRes?.bookingStatus === 'EXPIRED') {
            navigateToResult('expired', 'EXPIRED', 'Đã hết thời gian giữ chỗ 5 phút.', bookingId);
          }
        } catch {
          // Ignored
        }
      }
    };

    window.addEventListener('aero:notification', handleNotification);
    return () => window.removeEventListener('aero:notification', handleNotification);
  }, [bookingId, paymentId, navigateToResult]);

  const handleTimerExpire = useCallback(async () => {
    const state = useBookingStore.getState();
    const activeBookingId = state.bookingId;
    if (activeBookingId) {
      try {
        const statusRes = await bookingApi.getBookingStatus(activeBookingId);
        if (statusRes?.bookingStatus === 'CONFIRMED') {
          navigateToResult('success', 'SUCCESS', null, activeBookingId);
          return;
        }
      } catch {
        // Proceed to expired state
      }
    }
    if (state.seatLockId) {
      await bookingApi.releaseSeatLock(state.seatLockId).catch(() => {});
    }
    clearAllPassengerSeats();
    navigateToResult(
      'expired',
      'EXPIRED',
      'Đã hết thời gian giữ ghế và thanh toán 5 phút.',
      activeBookingId
    );
  }, [clearAllPassengerSeats, navigateToResult]);

  const handleConfirmPayment = async () => {
    if (!isAuthenticated || !user) {
      showToast('Vui lòng đăng nhập để thực hiện thanh toán.', 'info', 3500);
      openAuthModal('login');
      return;
    }

    setIsSubmitting(true);
    try {
      let currentBookingId = bookingId;

      // 1. Call initiateBooking if bookingId hasn't been created yet
      if (!currentBookingId) {
        if (!selectedFlight?.id) {
          showToast('Thiếu thông tin chuyến bay. Vui lòng chọn lại chuyến bay.', 'error');
          navigate('/flights/search/1');
          return;
        }

        const seatNumbers = passengers.map((p) => passengerSeats[p.id]?.seatCode).filter(Boolean);
        if (seatNumbers.length !== passengers.length) {
          showToast('Vui lòng chọn đủ ghế cho hành khách trước khi thanh toán.', 'error');
          navigate('/booking/seats');
          return;
        }

        const initiated = await bookingApi.initiateBooking({
          flightId: selectedFlight.id,
          seatNumbers,
          passengers: formatPassengersForContract(passengers),
          voucherCode: appliedVoucher?.code || undefined,
        });

        currentBookingId = initiated.id || initiated.bookingId;
        setBookingSession(initiated);
        setBookingResult({ ...initiated, flight: selectedFlight });
        setAuthoritativeBooking(initiated);
      }

      // 2. If a voucher is attached, ensure Saga finished ApplyVoucherCommand before creating Payment
      let statusSnapshot = await bookingApi.getBookingStatus(currentBookingId);
      if (appliedVoucher?.code && statusSnapshot?.currentStep === 'SEATS_LOCKED') {
        for (let attempt = 0; attempt < 8; attempt++) {
          await waitMs(350);
          statusSnapshot = await bookingApi.getBookingStatus(currentBookingId);
          if (
            statusSnapshot?.currentStep !== 'SEATS_LOCKED' ||
            statusSnapshot?.bookingStatus !== 'PENDING_PAYMENT'
          ) {
            break;
          }
        }
      }

      if (statusSnapshot?.bookingStatus === 'CONFIRMED') {
        navigateToResult('success', 'SUCCESS', null, currentBookingId);
        return;
      }
      if (
        statusSnapshot?.bookingStatus === 'PAYMENT_FAILED' ||
        statusSnapshot?.bookingStatus === 'CANCELLED'
      ) {
        navigateToResult(
          'failed',
          'FAILED',
          'Áp dụng mã giảm giá hoặc khởi tạo đặt chỗ không thành công. Ghế đã được mở khóa.',
          currentBookingId
        );
        return;
      }
      if (statusSnapshot?.bookingStatus === 'EXPIRED') {
        navigateToResult('expired', 'EXPIRED', 'Đã hết thời gian giữ ghế 5 phút.', currentBookingId);
        return;
      }

      const freshBooking = await bookingApi.getBookingById(currentBookingId);
      setAuthoritativeBooking(freshBooking);
      setBookingSession(freshBooking);

      // 3. Reuse active payment session only if same method & unexpired; otherwise createPayment
      const existingExpiryMs = parseExpiryMs(lockExpiresAt);
      const canReusePayment =
        paymentId &&
        checkoutUrl &&
        activePaymentMethod === paymentMethod &&
        (!existingExpiryMs || existingExpiryMs > Date.now());

      let targetCheckoutUrl = checkoutUrl;
      if (!canReusePayment) {
        const paymentRes = await paymentApi.createPayment({
          bookingId: currentBookingId,
          method: paymentMethod,
        });

        setPaymentSession(paymentRes);
        setActivePaymentMethod(paymentRes.method || paymentMethod);
        setPaymentAmount(paymentRes.amount ?? freshBooking.totalAmount);
        targetCheckoutUrl = paymentRes?.checkoutUrl || null;
      } else if (paymentAmount === null) {
        setPaymentAmount(freshBooking.totalAmount);
      }

      setIsQrModalOpen(true);

      if (
        targetCheckoutUrl &&
        typeof window !== 'undefined' &&
        typeof window.open === 'function'
      ) {
        try {
          window.open(targetCheckoutUrl, '_blank', 'noopener,noreferrer');
        } catch {
          // Popup blocked or unsupported environment; user can still click open button in modal
        }
      }
    } catch (err) {
      const msg = err?.message || 'Không thể khởi tạo phiên thanh toán. Vui lòng thử lại.';
      showToast(msg, 'error', 4500);

      if (bookingId && err?.status === 409) {
        try {
          const check = await bookingApi.getBookingStatus(bookingId);
          if (check?.bookingStatus === 'EXPIRED') {
            navigateToResult('expired', 'EXPIRED', 'Đơn đặt chỗ đã hết hạn.', bookingId);
          } else if (
            check?.bookingStatus === 'PAYMENT_FAILED' ||
            check?.bookingStatus === 'CANCELLED'
          ) {
            navigateToResult('failed', 'FAILED', msg, bookingId);
          }
        } catch {
          // Ignored
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!selectedFlight?.id && !bookingId) {
    return (
      <div className="payment-booking-page-wrapper">
        <BookingStepperHeader currentStep={3} />
        <div className="payment-booking-main-container">
          <div className="payment-missing-booking-card">
            <div className="missing-flight-icon-circle">
              <Plane size={32} />
            </div>
            <h2>Chưa có đơn đặt vé đang thanh toán</h2>
            <p>
              Vui lòng chọn chuyến bay, điền thông tin hành khách và chọn ghế trước khi thanh toán.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/flights/search/1')}
            >
              <ArrowLeft size={16} />
              <span>Tìm kiếm chuyến bay</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const effectiveAmount =
    paymentAmount ??
    authoritativeBooking?.totalAmount ??
    undefined;

  return (
    <div className="payment-booking-page-wrapper">
      <BookingStepperHeader currentStep={3} />

      <div className="payment-booking-main-container">
        <div className="payment-booking-layout-grid">
          <main className="payment-methods-col">
            <PaymentMethodCard />
          </main>

          <div className="payment-summary-col">
            {lockExpiresAt && (
              <div style={{ marginBottom: '16px' }}>
                <SeatLockCountdown onTimeExpire={handleTimerExpire} />
              </div>
            )}
            <PaymentSummaryCard
              onConfirmPayment={handleConfirmPayment}
              isSubmitting={isSubmitting}
              authoritativePricing={authoritativeBooking}
            />
          </div>
        </div>
      </div>

      <PaymentQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        bookingId={bookingId}
        paymentId={paymentId}
        paymentMethod={activePaymentMethod || paymentMethod}
        amount={effectiveAmount}
        checkoutUrl={checkoutUrl}
        expiresAt={lockExpiresAt}
        onPaymentConfirmed={() => {
          setIsQrModalOpen(false);
          showToast('Thanh toán thành công, có thể tắt trang này.', 'success', 6000);
        }}
        onPaymentFailed={(reason) => {
          showToast('Thanh toán không thành công. Đang chuyển trang kết quả...', 'error', 4000);
          navigateToResult('failed', 'FAILED', reason, bookingId);
        }}
        onPaymentExpired={(reason) => {
          showToast('Phiên thanh toán 5 phút đã hết hạn.', 'error', 4000);
          navigateToResult('expired', 'EXPIRED', reason, bookingId);
        }}
      />
    </div>
  );
}
