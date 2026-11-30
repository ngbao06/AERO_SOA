import React from 'react';
import { Plane, ArrowRight, ArrowLeft } from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import { useBookingStore } from '../../stores/useBookingStore';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import { isBirthDateValidForPassenger } from '../search/DatePickerPopover';
import {
  formatVND,
  formatTimeOnly,
  computeFlightDuration,
  getFlightPrices,
  computeVoucherDiscount,
} from './bookingFormatters';
import './BookingPriceSummaryCard.css';

const AIRLINE_LOGOS = {
  VN: '/assets/logo/logo.png',
  HVN: '/assets/logo/logo.png',
  VJ: '/assets/logo/vj.svg',
  QH: '/assets/logo/bamboo.png',
};

export default function BookingPriceSummaryCard() {
  const { selectedFlight, fromAirport, toAirport, departureDate, cabinClass } = useSearchStore();
  const { passengers, contactInfo, appliedVoucher } = useBookingStore();
  const showToast = useToastStore((state) => state.showToast);

  if (!selectedFlight) return null;

  const flight = selectedFlight;
  const airlineCode = (
    flight.airline?.code ||
    flight.airlineCode ||
    flight.flightNumber?.substring(0, 2) ||
    ''
  ).toUpperCase();
  const airlineName = flight.airline?.name || flight.airlineName || airlineCode || 'Hãng hàng không';
  const logoSrc = AIRLINE_LOGOS[airlineCode];

  const depIata = flight.departure?.iataCode || flight.departureAirport?.iataCode || fromAirport?.iataCode || '';
  const depCity = flight.departure?.city || flight.departureAirport?.city || fromAirport?.city || '';
  const depTime = formatTimeOnly(flight.departure?.time || flight.departureTime);

  const arrIata = flight.arrival?.iataCode || flight.arrivalAirport?.iataCode || toAirport?.iataCode || '';
  const arrCity = flight.arrival?.city || flight.arrivalAirport?.city || toAirport?.city || '';
  const arrTime = formatTimeOnly(flight.arrival?.time || flight.arrivalTime);

  const duration = computeFlightDuration(flight);

  const totalPassengers = Math.max(1, passengers.length);
  const isBusiness = cabinClass === 'BUSINESS';
  const { economy, business } = getFlightPrices(flight);
  const singleTicketPrice = isBusiness ? business : economy;

  const subtotalTickets = singleTicketPrice * totalPassengers;
  const discountAmount = computeVoucherDiscount(subtotalTickets, appliedVoucher);
  const finalTotal = Math.max(0, subtotalTickets - discountAmount);

  const handleProceedToSeats = () => {
    if (!contactInfo.fullName?.trim() || !contactInfo.email?.trim() || !contactInfo.phone?.trim()) {
      showToast('Vui lòng hoàn tất thông tin liên hệ (Họ tên, SĐT, Email).', 'error');
      return;
    }

    if (!/^\d{10}$/.test(contactInfo.phone.trim())) {
      showToast('Số điện thoại liên hệ phải gồm đúng 10 chữ số.', 'error');
      return;
    }

    for (let i = 0; i < passengers.length; i++) {
      const pax = passengers[i];
      const paxTitle = `${pax.typeLabel} ${pax.number || i + 1}`;

      if (!pax.isFilled || !pax.lastName?.trim() || !pax.firstName?.trim()) {
        showToast(`Vui lòng điền thông tin cho ${paxTitle} trước khi tiếp tục.`, 'error');
        return;
      }

      if (pax.lastName.trim().length < 2 || pax.firstName.trim().length < 2) {
        showToast(`${paxTitle}: Họ và Tên phải có tối thiểu 2 ký tự.`, 'error');
        return;
      }

      if (!pax.dateOfBirth) {
        showToast(`${paxTitle}: Vui lòng chọn ngày sinh.`, 'error');
        return;
      }

      if (!isBirthDateValidForPassenger(new Date(`${pax.dateOfBirth}T00:00:00`), pax.type)) {
        showToast(
          `${paxTitle}: Ngày sinh không khớp với quy định độ tuổi của ${pax.typeLabel}.`,
          'error'
        );
        return;
      }

      if (pax.type === 'ADULT' && !/^\d{12}$/.test(String(pax.identityDocument || '').trim())) {
        showToast(`${paxTitle}: Số CCCD phải gồm đúng 12 chữ số.`, 'error');
        return;
      }

      if (pax.phone?.trim() && !/^\d{10}$/.test(pax.phone.trim())) {
        showToast(`${paxTitle}: Số điện thoại phải gồm đúng 10 chữ số.`, 'error');
        return;
      }
    }

    navigate('/booking/seats');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <aside className="booking-summary-sidebar">
      <div className="summary-box flight-overview-box">
        <div className="summary-box-title">
          <h2>Tóm tắt chuyến đi</h2>
          <span className="cabin-badge-tag">
            {isBusiness ? 'Thương gia' : 'Phổ thông'}
          </span>
        </div>

        <div className="summary-airline-row">
          {logoSrc ? (
            <div className="partner-logos">
              <span className="partner-logo-card">
                <img src={logoSrc} alt={airlineName} loading="lazy" />
              </span>
            </div>
          ) : (
            <div className="summary-airline-fallback">{airlineCode || 'AE'}</div>
          )}
          <div>
            <strong>{airlineName}</strong>
            <span className="summary-flight-code">({flight.flightNumber || '---'})</span>
          </div>
        </div>

        <div className="summary-route-timeline">
          <div className="route-node">
            <span className="node-time">{depTime}</span>
            <strong className="node-code">{depIata}</strong>
            {depCity && <span className="node-city">{depCity}</span>}
          </div>

          <div className="route-mid">
            <span className="route-duration">{duration}</span>
            <div className="route-line-icon">
              <Plane size={24} />
            </div>
            <span className="route-direct-tag">Bay thẳng</span>
          </div>

          <div className="route-node text-right">
            <span className="node-time">{arrTime}</span>
            <strong className="node-code">{arrIata}</strong>
            {arrCity && <span className="node-city">{arrCity}</span>}
          </div>
        </div>

        <div className="summary-flight-date">
          Khởi hành: <strong>{departureDate || '--'}</strong>
        </div>
      </div>

      <div className="summary-box price-calculation-box">
        <div className="summary-box-title">
          <h2>Chi tiết giá thanh toán</h2>
        </div>

        <div className="price-lines-list">
          <div className="price-line-row">
            <span>
              {totalPassengers}x Vé {isBusiness ? 'Thương gia' : 'Phổ thông'}
            </span>
            <strong className="price-line-val">{formatVND(subtotalTickets)}</strong>
          </div>

          {appliedVoucher && (
            <div className="price-line-row discount-row">
              <div className="discount-code-label">
                <span>Giảm giá voucher</span>
                <span className="voucher-code-pill">({appliedVoucher.code})</span>
              </div>
              <strong className="discount-val">
                {appliedVoucher.pendingVerification
                  ? 'Chờ xác thực'
                  : `-${formatVND(discountAmount)}`}
              </strong>
            </div>
          )}
        </div>

        <div className="final-total-container">
          <div className="final-total-label">
            <h3>Tổng tiền tạm tính:</h3>
            <span className="no-tax-note">(Giá đã bao gồm dịch vụ tiêu chuẩn)</span>
          </div>
          <div className="final-total-amount">{formatVND(finalTotal)}</div>
        </div>

        <div className="summary-actions-group">
          <button
            type="button"
            className="btn-back-step"
            onClick={() => {
              navigate('/flights/search/1');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            title="Quay lại tìm kiếm chuyến bay"
          >
            <ArrowLeft size={18} strokeWidth={2.2} />
            <span>Quay lại</span>
          </button>

          <button
            type="button"
            className="btn-proceed-seats"
            onClick={handleProceedToSeats}
          >
            <span>Tiếp tục</span>
            <ArrowRight size={18} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </aside>
  );
}
