import React from 'react';
import { ArrowRight, ArrowLeft, Plane } from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import { useBookingStore } from '../../stores/useBookingStore';
import { navigate } from '../../utils/navigation';
import {
  formatVND,
  getFlightPrices,
  computeVoucherDiscount,
  getPassengerDisplayName,
} from './bookingFormatters';
import './BookingSeatSummaryCard.css';

export default function BookingSeatSummaryCard({
  activePassengerId,
  onSelectPassenger,
  onProceedToPayment,
  isSubmitting = false,
}) {
  const { selectedFlight, fromAirport, toAirport, departureDate, cabinClass } = useSearchStore();
  const { passengers, passengerSeats, appliedVoucher } = useBookingStore();

  if (!selectedFlight) return null;

  const flight = selectedFlight;
  const { economy, business } = getFlightPrices(flight);
  const totalPassengers = Math.max(1, passengers.length);

  // Authoritative backend ticket pricing depends on each chosen seat's cabinClass
  const subtotalTickets = passengers.reduce((sum, pax) => {
    const seat = passengerSeats[pax.id];
    const effectiveCabin = seat?.cabinClass || cabinClass || 'ECONOMY';
    return sum + (effectiveCabin === 'BUSINESS' ? business : economy);
  }, 0);

  const discountAmount = computeVoucherDiscount(subtotalTickets, appliedVoucher);
  const finalTotal = Math.max(0, subtotalTickets - discountAmount);

  const depIata = flight.departure?.iataCode || flight.departureAirport?.iataCode || fromAirport?.iataCode || '';
  const arrIata = flight.arrival?.iataCode || flight.arrivalAirport?.iataCode || toAirport?.iataCode || '';

  return (
    <div className="seat-summary-card">
      <div className="seat-summary-header">
        <div className="summary-title-row">
          <h2>Tóm tắt chọn ghế</h2>
          <span className="summary-pax-count-tag">{totalPassengers} Hành khách</span>
        </div>

        <div className="summary-flight-brief">
          <Plane size={15} className="plane-mini-icon" />
          <span>
            {depIata} → {arrIata} •{' '}
            {departureDate ? new Date(`${departureDate}T00:00:00`).toLocaleDateString('vi-VN') : '--'}
          </span>
        </div>
      </div>

      <div className="summary-passengers-seat-list">
        <div className="summary-section-label">Chi tiết ghế theo hành khách:</div>
        {passengers.map((pax, index) => {
          const seat = passengerSeats[pax.id];
          const isActive = pax.id === activePassengerId;
          const paxDisplayName = getPassengerDisplayName(pax, index);
          const paxPrice =
            (seat?.cabinClass || cabinClass) === 'BUSINESS' ? business : economy;

          return (
            <div
              key={pax.id || index}
              className={`summary-pax-seat-item ${isActive ? 'is-active-pax' : ''} ${seat ? 'has-assigned-seat' : ''}`}
              onClick={() => onSelectPassenger && onSelectPassenger(pax.id)}
              role="button"
              tabIndex={0}
              title="Bấm để chọn/đổi ghế cho hành khách này"
            >
              <div className="summary-pax-info">
                <div className="summary-pax-name">
                  <span>{index + 1}. {paxDisplayName}</span>
                  {isActive && <span className="active-marker-dot" title="Đang chọn ghế" />}
                </div>
                <div className="summary-pax-seat-desc">
                  {seat ? seat.desc : 'Chưa chọn ghế'}
                </div>
              </div>

              <div className="summary-pax-seat-badge">
                {seat ? (
                  <div className="assigned-seat-pill">
                    <span className="pill-seat-code">{seat.seatCode}</span>
                    <span className="pill-seat-fee">({formatVND(paxPrice)})</span>
                  </div>
                ) : (
                  <span className="unassigned-seat-pill">Chọn ghế</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="summary-price-calculation-box">
        <div className="price-calc-row">
          <span>Tiền vé ({totalPassengers} khách)</span>
          <span className="price-val">{formatVND(subtotalTickets)}</span>
        </div>

        {appliedVoucher && (
          <div className="price-calc-row voucher-discount-row">
            <span>Mã giảm giá ({appliedVoucher.code})</span>
            <span className="price-val">
              {appliedVoucher.pendingVerification
                ? 'Chờ xác thực'
                : `-${formatVND(discountAmount)}`}
            </span>
          </div>
        )}

        <div className="price-calc-total-row">
          <div>
            <span className="total-title">Tổng thanh toán:</span>
            <span className="no-tax-note">(Xác nhận giá chính thức khi giữ chỗ)</span>
          </div>
          <span className="final-total-amount">{formatVND(finalTotal)}</span>
        </div>
      </div>

      <div className="summary-actions-group">
        <button
          type="button"
          className="btn-back-step"
          disabled={isSubmitting}
          onClick={() => {
            navigate('/booking/passengers');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          title="Quay lại bước 1: Thông tin hành khách"
        >
          <ArrowLeft size={18} strokeWidth={2.2} />
          <span>Quay lại</span>
        </button>

        <button
          type="button"
          className="btn-continue-payment"
          disabled={isSubmitting}
          onClick={onProceedToPayment}
        >
          <span>{isSubmitting ? 'Đang giữ ghế...' : 'Tiếp tục thanh toán'}</span>
          <ArrowRight size={18} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
