import React, { useState, useEffect } from 'react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import PaymentMethodCard from '../components/booking/PaymentMethodCard';
import PaymentSummaryCard from '../components/booking/PaymentSummaryCard';
import PaymentQrModal from '../components/booking/PaymentQrModal';
import { useSearchStore } from '../stores/useSearchStore';
import { useBookingStore } from '../stores/useBookingStore';
import { useToastStore } from '../stores/useToastStore';
import { navigate } from '../utils/navigation';
import './PaymentBookingPage.css';

export default function PaymentBookingPage() {
  const { selectedFlight, cabinClass } = useSearchStore();
  const { passengers, passengerSeats, appliedVoucher, setBookingResult } = useBookingStore();
  const showToast = useToastStore((state) => state.showToast);

  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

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
            <PaymentSummaryCard onConfirmPayment={() => setIsQrModalOpen(true)} />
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

