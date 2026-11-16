import React from 'react';
import { ArrowRight, ArrowLeft, QrCode } from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import { useBookingStore } from '../../stores/useBookingStore';
import { navigate } from '../../utils/navigation';
import {
  formatVND,
  getFlightPrices,
  computeVoucherDiscount,
  PAYMENT_METHOD_LABELS,
} from './bookingFormatters';
import './PaymentSummaryCard.css';

export default function PaymentSummaryCard({
  onConfirmPayment,
  isSubmitting = false,
  authoritativePricing = null,
}) {
  const { selectedFlight, cabinClass } = useSearchStore();
  const {
    passengers,
    passengerSeats,
    appliedVoucher,
    paymentMethod,
    subtotalAmount,
    discountAmount,
    bookingResult,
  } = useBookingStore();

  const totalPassengers = Math.max(1, passengers.length);
  const { economy, business } = getFlightPrices(selectedFlight);

  const clientSubtotal = passengers.reduce((sum, pax) => {
    const seat = passengerSeats[pax.id];
    const effectiveCabin = seat?.cabinClass || cabinClass || 'ECONOMY';
    return sum + (effectiveCabin === 'BUSINESS' ? business : economy);
  }, 0);

  const resolvedSubtotal = Number(
    authoritativePricing?.subtotalAmount ??
      subtotalAmount ??
      bookingResult?.subtotalAmount ??
      clientSubtotal
  );

  const resolvedDiscount =
    authoritativePricing?.discountAmount !== undefined && authoritativePricing?.discountAmount !== null
      ? Number(authoritativePricing.discountAmount)
      : discountAmount !== null && discountAmount !== undefined && Number(discountAmount) > 0
        ? Number(discountAmount)
        : computeVoucherDiscount(resolvedSubtotal, appliedVoucher);

  const resolvedTotal = Number(
    authoritativePricing?.totalAmount ??
      bookingResult?.totalAmount ??
      Math.max(0, resolvedSubtotal - resolvedDiscount)
  );

  const hasBusinessSeat = passengers.some((p) => passengerSeats[p.id]?.cabinClass === 'BUSINESS');
  const displayCabin = hasBusinessSeat || cabinClass === 'BUSINESS' ? 'Hạng Thương gia' : 'Hạng Phổ thông';

  return (
    <aside className="payment-summary-card-sidebar">
      <div className="payment-summary-card">
        <div className="payment-summary-header">
          <div className="summary-title-row">
            <h2>Chi tiết thanh toán</h2>
            <span className="method-pill-badge">
              {PAYMENT_METHOD_LABELS[paymentMethod] || paymentMethod}
            </span>
          </div>
          <span className="summary-sub-note">
            Số lượng: {totalPassengers} hành khách • {displayCabin}
          </span>
        </div>

        <div className="payment-price-breakdown">
          <div className="price-item-row">
            <span className="price-item-label">
              Giá vé máy bay ({totalPassengers} khách)
            </span>
            <span className="price-item-val">{formatVND(resolvedSubtotal)}</span>
          </div>

          {(appliedVoucher || resolvedDiscount > 0) && (
            <div className="price-item-row discount-row">
              <span className="price-item-label">
                Voucher giảm giá {appliedVoucher?.code ? `(${appliedVoucher.code})` : ''}
              </span>
              <span className="price-item-val">
                {resolvedDiscount > 0
                  ? `-${formatVND(resolvedDiscount)}`
                  : appliedVoucher?.pendingVerification
                    ? 'Đang xác thực'
                    : '0 ₫'}
              </span>
            </div>
          )}

          <div className="price-item-total-row">
            <div>
              <span className="final-total-label">Tổng thanh toán:</span>
              <span className="zero-tax-tag">(Giá chính thức từ hệ thống)</span>
            </div>
            <span className="final-total-price">{formatVND(resolvedTotal)}</span>
          </div>
        </div>

        <div className="payment-actions-wrapper">
          <button
            type="button"
            className="btn-back-step"
            disabled={isSubmitting}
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
            disabled={isSubmitting}
            onClick={onConfirmPayment}
          >
            <QrCode size={19} strokeWidth={2.2} />
            <span>{isSubmitting ? 'Đang khởi tạo...' : 'Xác nhận thanh toán'}</span>
            <ArrowRight size={17} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </aside>
  );
}
