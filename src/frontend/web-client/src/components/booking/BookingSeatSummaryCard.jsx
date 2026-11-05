import React, { useState } from 'react';
import { ArrowRight, ArrowLeft, Plane, Loader2 } from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import { useBookingStore } from '../../stores/useBookingStore';
import { useToastStore } from '../../stores/useToastStore';
import bookingApi from '../../api/bookingApi';
import { navigate } from '../../utils/navigation';
import './BookingSeatSummaryCard.css';

const formatVND = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  const num = typeof val === 'string' ? parseFloat(val) : val;
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
};

export default function BookingSeatSummaryCard({ activePassengerId, onSelectPassenger }) {
  const { selectedFlight, fromAirport, toAirport, departureDate, cabinClass } = useSearchStore();
  const { passengers, passengerSeats, appliedVoucher, setLockData } = useBookingStore();
  const showToast = useToastStore((state) => state.showToast);
  const [isLocking, setIsLocking] = useState(false);

  // Thông tin chuyến bay (fallback sang mock chuẩn nếu user vào trực tiếp)
  const flight = selectedFlight || {
    flightNumber: 'VN-210',
    airline: { code: 'VN', name: 'Vietnam Airlines' },
    departure: { iataCode: fromAirport?.iataCode || 'SGN', city: fromAirport?.city || 'TP. Hồ Chí Minh', time: '22:40' },
    arrival: { iataCode: toAirport?.iataCode || 'HAN', city: toAirport?.city || 'Hà Nội', time: '00:50' },
    duration: '2 giờ 10 phút',
    prices: { economy: 1650000, business: 3500000 },
  };

  const isBusiness = cabinClass === 'BUSINESS';
  const totalPassengers = Math.max(1, passengers.length);
  const singleTicketPrice = isBusiness
    ? (flight.prices?.business || 3500000)
    : (flight.prices?.economy || flight.priceEconomy || 1650000);

  const subtotalTickets = singleTicketPrice * totalPassengers;

  // Tính tổng phụ phí ghế đã chọn
  let totalSeatFee = 0;
  Object.values(passengerSeats).forEach((seat) => {
    if (seat?.fee) {
      totalSeatFee += seat.fee;
    }
  });

  // Tính số tiền voucher được giảm
  let discountAmount = 0;
  if (appliedVoucher) {
    if (appliedVoucher.discountType === 'PERCENT') {
      discountAmount = Math.round((subtotalTickets * appliedVoucher.discountValue) / 100);
    } else {
      discountAmount = appliedVoucher.discountValue || 0;
    }
  }

  // TỔNG TIỀN CUỐI CÙNG PHẢI TRẢ (KHÔNG CÓ THUẾ THEO YÊU CẦU CỦA USER)
  const finalTotal = Math.max(0, subtotalTickets + totalSeatFee - discountAmount);

  // Kiểm tra số lượng ghế đã chọn
  const assignedSeatsCount = Object.keys(passengerSeats).length;
  const isAllSeatsAssigned = assignedSeatsCount === passengers.length;

  // Chuyển sang bước thanh toán với khóa ghế Redis phân tán
  const handleProceedToPayment = async () => {
    // 1. Kiểm tra nếu chưa chọn bất kỳ ghế nào
    if (assignedSeatsCount === 0) {
      showToast('Vui lòng chọn chỗ ngồi cho chuyến bay trước khi tiếp tục thanh toán.', 'error');
      return;
    }

    // 2. Kiểm tra nếu chưa chọn đủ ghế cho toàn bộ hành khách
    if (!isAllSeatsAssigned) {
      const missingCount = passengers.length - assignedSeatsCount;
      showToast(
        `Vui lòng chọn đủ ghế cho toàn bộ hành khách (còn ${missingCount} hành khách chưa có ghế).`,
        'error'
      );
      return;
    }

    let rawId = selectedFlight?.flightId || selectedFlight?.id || 'FLT-0001';
    let flightId = 'FLT-0001';
    if (typeof rawId === 'number') {
      flightId = `FLT-${String(rawId).padStart(4, '0')}`;
    } else if (typeof rawId === 'string') {
      const trimmed = rawId.trim();
      if (/^FLT-\d{4}$/i.test(trimmed)) {
        flightId = trimmed.toUpperCase();
      } else {
        const numMatch = trimmed.match(/(\d+)$/);
        flightId = numMatch ? `FLT-${numMatch[1].padStart(4, '0')}` : 'FLT-0001';
      }
    }

    const seatNumbers = Object.values(passengerSeats).map((s) => s.seatCode);

    if (flightId) {
      setIsLocking(true);
      try {
        const lockRes = await bookingApi.lockSeats(flightId, seatNumbers);
        const lockId = lockRes?.lockId || lockRes?.data?.lockId;
        if (!lockId) {
          throw new Error('Máy chủ không trả về mã giữ chỗ (lockId) hợp lệ.');
        }
        const rawTokens = lockRes?.lockedSeats || lockRes?.data?.lockedSeats || [];
        const tokens = rawTokens.map((item) => (typeof item === 'string' ? item : item.lockToken || item.seatNumber));
        const expiresAt = lockRes?.expiresAt || lockRes?.data?.expiresAt || Date.now() + 300000;
        setLockData(lockId, tokens, expiresAt);
        showToast('Đã giữ chỗ phân tán 5 phút trên Redis thành công!', 'success', 2500);
      } catch (err) {
        showToast(err.message || 'Không thể giữ chỗ ghế đã chọn. Vui lòng thử ghế khác.', 'error');
        setIsLocking(false);
        return;
      }
      setIsLocking(false);
    }

    navigate('/booking/payment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToPassengers = async () => {
    const { lockId, setLockData: clearLocks } = useBookingStore.getState();
    if (lockId) {
      try {
        await bookingApi.releaseSeatLock(lockId);
      } catch (e) {
        console.warn('Failed to release lock on back navigation:', e);
      }
      clearLocks(null, [], null);
    }
    navigate('/booking/passengers');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="seat-summary-card">
        {/* Tiêu đề card */}
        <div className="seat-summary-header">
          <div className="summary-title-row">
            <h2>Tóm tắt chọn ghế</h2>
            <span className="summary-pax-count-tag">
              {totalPassengers} Hành khách
            </span>
          </div>

          <div className="summary-flight-brief">
            <Plane size={15} className="plane-mini-icon" />
            <span>
              {flight.departure?.iataCode || 'SGN'} → {flight.arrival?.iataCode || 'HAN'} •{' '}
              {departureDate ? new Date(departureDate).toLocaleDateString('vi-VN') : '24/10/2026'}
            </span>
          </div>
        </div>

        {/* Danh sách hành khách & Ghế được gán */}
        <div className="summary-passengers-seat-list">
          <div className="summary-section-label">Chi tiết ghế theo hành khách:</div>
          {passengers.map((pax, index) => {
            const seat = passengerSeats[pax.id];
            const isActive = pax.id === activePassengerId;
            const paxDisplayName = pax.firstName
              ? `${pax.lastName} ${pax.firstName}`
              : `${pax.typeLabel || 'Hành khách'} ${index + 1}`;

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
                      {seat.fee > 0 && (
                        <span className="pill-seat-fee">(+{formatVND(seat.fee)})</span>
                      )}
                    </div>
                  ) : (
                    <span className="unassigned-seat-pill">Chọn ghế</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bảng chi tiết giá (KHÔNG CÓ THUẾ THEO YÊU CẦU) */}
        <div className="summary-price-calculation-box">
          {/* Tiền vé */}
          <div className="price-calc-row">
            <span>Tiền vé ({totalPassengers} khách)</span>
            <span className="price-val">{formatVND(subtotalTickets)}</span>
          </div>

          {/* Phụ phí ghế */}
          <div className="price-calc-row highlight-seat-fee">
            <span>Phụ phí chọn ghế</span>
            <span className="price-val">
              {totalSeatFee > 0 ? `+${formatVND(totalSeatFee)}` : '0 ₫'}
            </span>
          </div>

          {/* Voucher giảm giá */}
          {appliedVoucher && (
            <div className="price-calc-row voucher-discount-row">
              <span>Mã giảm giá ({appliedVoucher.code})</span>
              <span className="price-val">-{formatVND(discountAmount)}</span>
            </div>
          )}

          {/* Tổng tiền cuối cùng */}
          <div className="price-calc-total-row">
            <div>
              <span className="total-title">Tổng thanh toán:</span>
              <span className="no-tax-note">(Giá cuối cùng, không có thuế)</span>
            </div>
            <span className="final-total-amount">{formatVND(finalTotal)}</span>
          </div>
        </div>

        {/* Nút hành động: Quay lại bước trước & Tiếp tục thanh toán */}
        <div className="summary-actions-group">
          <button
            type="button"
            className="btn-back-step"
            onClick={handleBackToPassengers}
            title="Quay lại bước 1: Thông tin hành khách"
          >
            <ArrowLeft size={18} strokeWidth={2.2} />
            <span>Quay lại</span>
          </button>

          <button
            type="button"
            className="btn-continue-payment"
            onClick={handleProceedToPayment}
            disabled={isLocking}
          >
            <span>{isLocking ? 'Đang giữ chỗ...' : 'Tiếp tục thanh toán'}</span>
            {isLocking ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} strokeWidth={2.5} />}
          </button>
        </div>
      </div>
  );
}
