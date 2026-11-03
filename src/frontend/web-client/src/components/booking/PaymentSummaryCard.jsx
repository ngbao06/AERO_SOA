import React from 'react';
import { ArrowRight, ArrowLeft, QrCode } from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import { useBookingStore } from '../../stores/useBookingStore';
import { navigate } from '../../utils/navigation';
import './PaymentSummaryCard.css';

const formatVND = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  const num = typeof val === 'string' ? parseFloat(val) : val;
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
};

export default function PaymentSummaryCard({ onConfirmPayment, isSubmitting = false }) {
  const { selectedFlight, cabinClass } = useSearchStore();
  const { passengers, passengerSeats, appliedVoucher, paymentMethod } = useBookingStore();

  const totalPassengers = Math.max(1, passengers.length);
  const isBusiness = cabinClass === 'BUSINESS';
  const singleTicketPrice = isBusiness
    ? (selectedFlight?.prices?.business || 3500000)
    : (selectedFlight?.prices?.economy || selectedFlight?.priceEconomy || 1650000);

  const subtotalTickets = singleTicketPrice * totalPassengers;

  // Tính phụ phí ghế
  let totalSeatFee = 0;
  Object.values(passengerSeats).forEach((seat) => {
    if (seat?.fee) {
      totalSeatFee += seat.fee;
    }
  });

  // Giảm giá voucher
  let discountAmount = 0;
  if (appliedVoucher) {
    if (appliedVoucher.discountType === 'PERCENT') {
      discountAmount = Math.round((subtotalTickets * appliedVoucher.discountValue) / 100);
    } else {
      discountAmount = appliedVoucher.discountValue || 0;
    }
  }

  // TỔNG TIỀN THANH TOÁN (KHÔNG CÓ THUẾ THEO YÊU CẦU CỦA USER)
  const finalTotal = Math.max(0, subtotalTickets + totalSeatFee - discountAmount);

  return (
    <aside className="payment-summary-card-sidebar">
      <div className="payment-summary-card">
        {/* Tiêu đề tóm tắt */}
        <div className="payment-summary-header">
          <div className="summary-title-row">
            <h2>Chi tiết thanh toán</h2>
            <span className="method-pill-badge">
              {paymentMethod === 'MOMO' ? 'Ví MoMo' : 'VNPAY-QR'}
            </span>
          </div>
          <span className="summary-sub-note">
            Số lượng: {totalPassengers} hành khách • {isBusiness ? 'Hạng Thương gia' : 'Hạng Phổ thông'}
          </span>
        </div>

        {/* Các dòng giá chi tiết */}
        <div className="payment-price-breakdown">
          {/* Tiền vé */}
          <div className="price-item-row">
            <span className="price-item-label">
              Giá vé máy bay ({totalPassengers} khách)
            </span>
            <span className="price-item-val">{formatVND(subtotalTickets)}</span>
          </div>

          {/* Phụ phí ghế */}
          <div className="price-item-row seat-fee-row">
            <span className="price-item-label">Phụ phí chọn ghế</span>
            <span className="price-item-val">
              {totalSeatFee > 0 ? `+${formatVND(totalSeatFee)}` : '0 ₫ (Miễn phí)'}
            </span>
          </div>

          {/* Giảm giá voucher */}
          {appliedVoucher && (
            <div className="price-item-row discount-row">
              <span className="price-item-label">Voucher giảm giá ({appliedVoucher.code})</span>
              <span className="price-item-val">-{formatVND(discountAmount)}</span>
            </div>
          )}

          {/* Tổng tiền cuối cùng */}
          <div className="price-item-total-row">
            <div>
              <span className="final-total-label">Tổng thanh toán:</span>
              <span className="zero-tax-tag">(Giá cuối cùng, không có thuế)</span>
            </div>
            <span className="final-total-price">{formatVND(finalTotal)}</span>
          </div>
        </div>

        {/* Nút bấm hành động: Quay lại bước trước & Xác nhận thanh toán */}
        <div className="payment-actions-wrapper">
          <button
            type="button"
            className="btn-back-step"
            onClick={() => {
              navigate('/booking/seats');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            title="Quay lại bước 2: Chọn ghế máy bay"
          >
            <ArrowLeft size={18} strokeWidth={2.2} />
            <span>Quay lại</span>
          </button>

          <button
            type="button"
            className="btn-confirm-payment"
            onClick={onConfirmPayment}
            disabled={isSubmitting}
          >
            <QrCode size={19} strokeWidth={2.2} />
            <span>{isSubmitting ? 'Đang tạo giao dịch...' : 'Xác nhận thanh toán'}</span>
            <ArrowRight size={17} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </aside>
  );
}

