import React from 'react';
import { ShieldCheck, CheckCircle2, Circle, Plane, User, Phone, Mail, Landmark, FlaskConical } from 'lucide-react';
import { useBookingStore } from '../../stores/useBookingStore';
import { useSearchStore } from '../../stores/useSearchStore';
import {
  formatTimeOnly,
  formatFlightDate,
  getPassengerDisplayName,
} from './bookingFormatters';
import './PaymentMethodCard.css';

export default function PaymentMethodCard() {
  const {
    paymentMethod,
    setPaymentMethod,
    passengers,
    passengerSeats,
    contactInfo,
    bookingId,
  } = useBookingStore();
  const { selectedFlight, fromAirport, toAirport, departureDate } = useSearchStore();

  const flight = selectedFlight;
  const depIata = flight?.departure?.iataCode || flight?.departureAirport?.iataCode || fromAirport?.iataCode || '';
  const depCity = flight?.departure?.city || flight?.departureAirport?.city || fromAirport?.city || depIata;
  const depTime = formatTimeOnly(flight?.departure?.time || flight?.departureTime);

  const arrIata = flight?.arrival?.iataCode || flight?.arrivalAirport?.iataCode || toAirport?.iataCode || '';
  const arrCity = flight?.arrival?.city || flight?.arrivalAirport?.city || toAirport?.city || arrIata;
  const arrTime = formatTimeOnly(flight?.arrival?.time || flight?.arrivalTime);

  const flightDateStr =
    departureDate ||
    (flight?.departure?.time && flight.departure.time.includes('T')
      ? flight.departure.time.split('T')[0]
      : '');

  return (
    <div className="payment-method-card-wrapper">
      <section className="payment-method-box" aria-label="Lựa chọn phương thức thanh toán">
        <div className="payment-method-header">
          <h2>Chọn phương thức thanh toán</h2>
          <p className="payment-method-subtitle">
            Giao dịch được xử lý an toàn qua cổng thanh toán liên kết trực tiếp
          </p>
        </div>

        <div className="payment-options-list">
          {/* VNPAY */}
          <div
            className={`payment-option-card ${paymentMethod === 'VNPAY' ? 'is-selected' : ''}`}
            onClick={() => setPaymentMethod('VNPAY')}
            role="radio"
            aria-checked={paymentMethod === 'VNPAY'}
            tabIndex={0}
          >
            <div className="option-radio-indicator">
              {paymentMethod === 'VNPAY' ? (
                <CheckCircle2 size={22} className="radio-icon checked" />
              ) : (
                <Circle size={22} className="radio-icon unchecked" />
              )}
            </div>

            <div className="option-brand-logo vnpay-logo">
              <span className="logo-text-vn">VN</span>
              <span className="logo-text-pay">PAY</span>
              <span className="logo-text-qr">QR</span>
            </div>

            <div className="option-info-col">
              <div className="option-title-row">
                <span className="option-title">Cổng thanh toán VNPAY-QR</span>
                <span className="option-badge-tag blue">Hỗ trợ 40+ Ngân hàng</span>
              </div>
              <p className="option-description">
                Thanh toán qua cổng Sandbox VNPAY bằng ứng dụng ngân hàng hoặc thẻ nội địa.
              </p>
            </div>
          </div>

          {/* MOMO */}
          <div
            className={`payment-option-card ${paymentMethod === 'MOMO' ? 'is-selected' : ''}`}
            onClick={() => setPaymentMethod('MOMO')}
            role="radio"
            aria-checked={paymentMethod === 'MOMO'}
            tabIndex={0}
          >
            <div className="option-radio-indicator">
              {paymentMethod === 'MOMO' ? (
                <CheckCircle2 size={22} className="radio-icon checked momo-checked" />
              ) : (
                <Circle size={22} className="radio-icon unchecked" />
              )}
            </div>

            <div className="option-brand-logo momo-logo">
              <span className="logo-momo-inner">momo</span>
            </div>

            <div className="option-info-col">
              <div className="option-title-row">
                <span className="option-title">Ví điện tử MoMo</span>
                <span className="option-badge-tag pink">Thanh toán tức thì</span>
              </div>
              <p className="option-description">
                Thanh toán nhanh qua cổng Sandbox MoMo. Miễn phí giao dịch và xác nhận tức thì.
              </p>
            </div>
          </div>

          {/* BANK TRANSFER (VietQR) */}
          <div
            className={`payment-option-card ${paymentMethod === 'BANK_TRANSFER' ? 'is-selected' : ''}`}
            onClick={() => setPaymentMethod('BANK_TRANSFER')}
            role="radio"
            aria-checked={paymentMethod === 'BANK_TRANSFER'}
            tabIndex={0}
          >
            <div className="option-radio-indicator">
              {paymentMethod === 'BANK_TRANSFER' ? (
                <CheckCircle2 size={22} className="radio-icon checked" />
              ) : (
                <Circle size={22} className="radio-icon unchecked" />
              )}
            </div>

            <div className="option-brand-logo bank-logo">
              <Landmark size={20} />
            </div>

            <div className="option-info-col">
              <div className="option-title-row">
                <span className="option-title">Chuyển khoản ngân hàng (VietQR)</span>
                <span className="option-badge-tag blue">QR 24/7</span>
              </div>
              <p className="option-description">
                Tạo mã VietQR động với đúng số tiền và nội dung chuyển khoản của đơn đặt chỗ.
              </p>
            </div>
          </div>

          {/* MOCK SANDBOX */}
          <div
            className={`payment-option-card ${paymentMethod === 'MOCK' ? 'is-selected' : ''}`}
            onClick={() => setPaymentMethod('MOCK')}
            role="radio"
            aria-checked={paymentMethod === 'MOCK'}
            tabIndex={0}
          >
            <div className="option-radio-indicator">
              {paymentMethod === 'MOCK' ? (
                <CheckCircle2 size={22} className="radio-icon checked" />
              ) : (
                <Circle size={22} className="radio-icon unchecked" />
              )}
            </div>

            <div className="option-brand-logo sandbox-logo">
              <FlaskConical size={20} />
            </div>

            <div className="option-info-col">
              <div className="option-title-row">
                <span className="option-title">Cổng thanh toán Sandbox</span>
                <span className="option-badge-tag blue">Kiểm thử hệ thống</span>
              </div>
              <p className="option-description">
                Mở liên kết thanh toán Sandbox nội bộ để kiểm thử luồng xác nhận IPN và phát hành vé.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="booking-recap-box" aria-label="Thông tin vé và người nhận">
        <div className="recap-header-title">
          <Plane size={18} className="plane-icon" />
          <span>Kiểm tra lại thông tin vé & liên hệ trước khi thanh toán</span>
          {bookingId && (
            <span className="recap-booking-id-pill">Mã đặt chỗ: {bookingId.slice(0, 8)}…</span>
          )}
        </div>

        {flight && (
          <div className="recap-flight-segment">
            <div className="recap-route">
              <strong>{depCity} ({depIata})</strong>
              <span className="route-arrow">➔</span>
              <strong>{arrCity} ({arrIata})</strong>
              <span className="recap-flight-number">
                • {flight.flightNumber} ({flight.airline?.name || flight.airlineName || ''})
              </span>
            </div>
            <div className="recap-flight-meta">
              <span>{formatFlightDate(flightDateStr)}</span>
              <span> • </span>
              <span>{depTime} - {arrTime}</span>
            </div>
          </div>
        )}

        <div className="recap-passengers-section">
          <div className="recap-sub-label">Hành khách & Chỗ ngồi:</div>
          <div className="recap-passengers-grid">
            {passengers.map((pax, index) => {
              const seat = passengerSeats[pax.id];
              const paxName = getPassengerDisplayName(pax, index);
              return (
                <div key={pax.id || index} className="recap-pax-item">
                  <div className="recap-pax-name">
                    <User size={14} className="user-icon" />
                    <span>{paxName}</span>
                    <span className="pax-type-badge">({pax.typeLabel || 'Người lớn'})</span>
                  </div>
                  <div className="recap-pax-seat">
                    Ghế: <strong>{seat?.seatCode || 'Chưa gán'}</strong>
                    {seat?.desc && <span className="seat-sub-desc">({seat.desc})</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="recap-contact-section">
          <div className="recap-sub-label">Người nhận vé điện tử:</div>
          <div className="recap-contact-row">
            <span><strong>{contactInfo.fullName || 'Chưa cập nhật'}</strong></span>
            <span>•</span>
            <span className="contact-item">
              <Phone size={13} /> {contactInfo.phone || 'Chưa cập nhật'}
            </span>
            <span>•</span>
            <span className="contact-item">
              <Mail size={13} /> {contactInfo.email || 'Chưa cập nhật'}
            </span>
          </div>
        </div>
      </section>

      <div className="payment-security-guarantee-box">
        <ShieldCheck size={20} className="shield-check-icon" />
        <div className="security-text">
          <strong>Bảo mật thanh toán chuẩn quốc tế</strong>
          <p>
            Mọi thông tin giao dịch được mã hóa và đối soát trực tiếp với máy chủ thanh toán. AERO không lưu trữ thông tin thẻ của quý khách.
          </p>
        </div>
      </div>
    </div>
  );
}
