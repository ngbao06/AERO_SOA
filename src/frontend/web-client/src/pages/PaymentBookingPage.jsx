import React, { useState, useEffect } from 'react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import PaymentMethodCard from '../components/booking/PaymentMethodCard';
import PaymentSummaryCard from '../components/booking/PaymentSummaryCard';
import PaymentQrModal from '../components/booking/PaymentQrModal';
import { useSearchStore } from '../stores/useSearchStore';
import { useBookingStore } from '../stores/useBookingStore';
import { useToastStore } from '../stores/useToastStore';
import { useAuthStore } from '../stores/useAuthStore';
import bookingApi from '../api/bookingApi';
import { navigate } from '../utils/navigation';
import './PaymentBookingPage.css';

export default function PaymentBookingPage() {
  const { selectedFlight, cabinClass } = useSearchStore();
  const {
    passengers,
    passengerSeats,
    appliedVoucher,
    lockId,
    lockTokens,
    paymentMethod,
    createdBooking,
    createdPayment,
    setCreatedBooking,
    setCreatedPayment,
    setBookingResult,
  } = useBookingStore();
  const showToast = useToastStore((state) => state.showToast);
  const { isAuthenticated, openAuthModal } = useAuthStore();

  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isCreatingBooking, setIsCreatingBooking] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Tính tổng tiền thanh toán để truyền vào Modal QR (KHÔNG CÓ THUẾ)
  const totalPassengers = Math.max(1, passengers.length);
  const isBusiness = cabinClass === 'BUSINESS';
  const singleTicketPrice = isBusiness
    ? (selectedFlight?.prices?.business || 3500000)
    : (selectedFlight?.prices?.economy || selectedFlight?.priceEconomy || 1650000);

  const subtotalTickets = singleTicketPrice * totalPassengers;

  let totalSeatFee = 0;
  Object.values(passengerSeats).forEach((seat) => {
    if (seat?.fee) totalSeatFee += seat.fee;
  });

  let discountAmount = 0;
  if (appliedVoucher) {
    if (appliedVoucher.discountType === 'PERCENT') {
      discountAmount = Math.round((subtotalTickets * appliedVoucher.discountValue) / 100);
    } else {
      discountAmount = appliedVoucher.discountValue || 0;
    }
  }

  const finalTotal = Math.max(0, subtotalTickets + totalSeatFee - discountAmount);

  // Xử lý tạo booking PENDING_PAYMENT và khởi tạo phiên thanh toán thật
  const handleStartPayment = async () => {
    if (!isAuthenticated) {
      showToast('Vui lòng đăng nhập tài khoản hành khách để hoàn tất đặt vé và thanh toán.', 'warning');
      openAuthModal('login');
      return;
    }

    const flightId = selectedFlight?.flightId || selectedFlight?.id;
    if (!flightId) {
      showToast('Chưa chọn chuyến bay. Đang chuyển hướng về trang tìm kiếm...', 'warning');
      navigate('/flight-search');
      return;
    }

    setIsCreatingBooking(true);
    try {
      let currentBooking = createdBooking;
      if (!currentBooking) {
        const bookingPayload = {
          flightId,
          seatLockId: lockId || undefined,
          passengers: passengers.map((p) => ({
            fullName: `${p.lastName} ${p.firstName}`.trim() || 'Hanh khach',
            idCard: p.identityDocument || '079200001234',
            identityDocument: p.identityDocument || '079200001234',
            seatNumber: passengerSeats[p.id]?.seatCode,
            ticketType: cabinClass || 'ECONOMY',
          })),
          lockTokens: lockTokens && lockTokens.length > 0 ? lockTokens : Object.values(passengerSeats).map((s) => s.seatCode),
          voucherCode: appliedVoucher?.code || undefined,
        };
        const bkRes = await bookingApi.createBooking(bookingPayload);
        currentBooking = bkRes?.data || bkRes;
        setCreatedBooking(currentBooking);
        showToast(`Đã tạo đơn đặt vé ${currentBooking.pnr || ''} (PENDING_PAYMENT)`, 'info', 2500);
      }

      const bookingId = currentBooking?.bookingId || currentBooking?.id;
      if (!bookingId) {
        throw new Error('Không thể xác định mã đơn đặt chỗ (bookingId) để khởi tạo phiên thanh toán.');
      }

      const existingPayBookingId = createdPayment?.bookingId || createdPayment?.booking_id;
      const currentPayId = createdPayment?.paymentId || createdPayment?.id || createdPayment?.payment_id;

      if (!currentPayId || existingPayBookingId !== bookingId) {
        const idemKey = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `idemp-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
        const payRes = await bookingApi.createPayment({
          bookingId,
          method: paymentMethod === 'MOMO' ? 'MOMO' : 'VNPAY',
          provider: paymentMethod === 'MOMO' ? 'MOMO' : 'VNPAY',
          returnUrl: `${window.location.origin}/booking/result`,
        }, idemKey);
        const payData = payRes?.data || payRes;
        setCreatedPayment(payData);
      }

      setIsQrModalOpen(true);
    } catch (err) {
      showToast(err.message || 'Không thể tạo đơn đặt chỗ hoặc khởi tạo giao dịch thanh toán.', 'error');
    } finally {
      setIsCreatingBooking(false);
    }
  };

  // Xử lý khi xác nhận thanh toán thành công qua QR
  const handlePaymentSuccess = (resultData) => {
    setIsQrModalOpen(false);
    setBookingResult({
      ...resultData,
      totalAmount: finalTotal,
      flight: selectedFlight,
      passengers,
      passengerSeats,
    });

    showToast('Thanh toán thành công! Đang chuyển đến vé điện tử...', 'success', 3000);
    navigate('/booking/result');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="payment-booking-page-wrapper">
      {/* 1. Mini Navbar: Hiển thị tiến trình 4 bước (Bước 1 & 2: Xanh lá Tick ✓, Bước 3: Màu Cam - Active) */}
      <BookingStepperHeader currentStep={3} />

      {/* 2. Container Nội dung chính (Bố cục 2 Cột) */}
      <div className="payment-booking-main-container">
        <div className="payment-booking-layout-grid">
          {/* CỘT TRÁI: CHỌN PHƯƠNG THỨC THANH TOÁN (MOMO / VNPAY) + KIỂM TRA LẠI THÔNG TIN */}
          <main className="payment-methods-col">
            <PaymentMethodCard />
          </main>

          {/* CỘT PHẢI: HIỆN TỔNG GIÁ + BUTTON XÁC NHẬN THANH TOÁN (STICKY) */}
          <div className="payment-summary-col">
            <PaymentSummaryCard onConfirmPayment={handleStartPayment} isSubmitting={isCreatingBooking} />
          </div>
        </div>
      </div>

      {/* 3. MODAL MÃ QR THANH TOÁN (HIỂN THỊ KHI BẤM XÁC NHẬN THANH TOÁN) */}
      <PaymentQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        onPaymentSuccess={handlePaymentSuccess}
        totalAmount={finalTotal}
      />
    </div>
  );
}

