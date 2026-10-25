import React from 'react';
import { ShieldCheck, CheckCircle2, Circle, Plane, User, Phone, Mail } from 'lucide-react';
import { useBookingStore } from '../../stores/useBookingStore';
import { useSearchStore } from '../../stores/useSearchStore';
import './PaymentMethodCard.css';

export default function PaymentMethodCard() {
  const { paymentMethod, setPaymentMethod, passengers, passengerSeats, contactInfo } = useBookingStore();
  const { selectedFlight, fromAirport, toAirport, departureDate } = useSearchStore();

  const flight = selectedFlight || {
    flightNumber: 'VN-210',
    airline: { code: 'VN', name: 'Vietnam Airlines' },
    departure: { iataCode: fromAirport?.iataCode || 'SGN', city: fromAirport?.city || 'TP. Hồ Chí Minh', time: '22:40' },
    arrival: { iataCode: toAirport?.iataCode || 'HAN', city: toAirport?.city || 'Hà Nội', time: '00:50' },
    duration: '2 giờ 10 phút',
  };

  return (
    <div className="payment-method-card-wrapper">
      {/* 1. KHỐI CHỌN PHƯƠNG THỨC THANH TOÁN (MOMO / VNPAY) */}
      <section className="payment-method-box" aria-label="Lựa chọn phương thức thanh toán">
        <div className="payment-method-header">
          <h2>Chọn phương thức thanh toán</h2>
          <p className="payment-method-subtitle">
            Giao dịch được xử lý an toàn qua cổng thanh toán liên kết trực tiếp
          </p>
        </div>

        <div className="payment-options-list">
          {/* OPTION 1: VNPAY-QR */}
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
                Quét mã QR qua ứng dụng ngân hàng (VCB, BIDV, Techcombank, Vietinbank, MB...) hoặc ví điện tử VNPAY.
              </p>
            </div>
          </div>

          {/* OPTION 2: VÍ MOMO */}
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
                Mở ứng dụng MoMo trên điện thoại và quét mã QR để thanh toán. Miễn phí giao dịch và xác nhận ngay.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. KHỐI TÓM TẮT ĐƠN HÀNG & THÔNG TIN HÀNH KHÁCH ĐÃ NHẬP */}
      <section className="booking-recap-box" aria-label="Thông tin vé và người nhận">
        <div className="recap-header-title">
          <Plane size={18} className="plane-icon" />
          <span>Kiểm tra lại thông tin vé & liên hệ trước khi thanh toán</span>
        </div>

        {/* Chuyến bay */}
        <div className="recap-flight-segment">
          <div className="recap-route">
            <strong>{flight.departure?.city} ({flight.departure?.iataCode})</strong>
            <span className="route-arrow">➔</span>
            <strong>{flight.arrival?.city} ({flight.arrival?.iataCode})</strong>
            <span className="recap-flight-number">• {flight.flightNumber} ({flight.airline?.name})</span>
          </div>
          <div className="recap-flight-meta">
            <span>{departureDate ? new Date(departureDate).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }) : 'Thứ Năm, 24/10/2026'}</span>
            <span>•</span>
            <span>{flight.departure?.time} - {flight.arrival?.time}</span>
          </div>
        </div>

        {/* Danh sách hành khách & Ghế */}
        <div className="recap-passengers-section">
          <div className="recap-sub-label">Hành khách & Chỗ ngồi:</div>
          <div className="recap-passengers-grid">
            {passengers.map((pax, index) => {
              const seat = passengerSeats[pax.id];
              const paxName = pax.firstName ? `${pax.lastName} ${pax.firstName}` : `Hành khách ${index + 1}`;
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

        {/* Thông tin liên hệ */}
        <div className="recap-contact-section">
          <div className="recap-sub-label">Người nhận vé điện tử:</div>
          <div className="recap-contact-row">
            <span><strong>{contactInfo.fullName || 'Nguyễn Văn An'}</strong></span>
            <span>•</span>
            <span className="contact-item"><Phone size={13} /> {contactInfo.phone || '0987654321'}</span>
            <span>•</span>
            <span className="contact-item"><Mail size={13} /> {contactInfo.email || 'nguyenvanan@gmail.com'}</span>
          </div>
        </div>
      </section>

      {/* 3. CAM KẾT BẢO MẬT */}
      <div className="payment-security-guarantee-box">
        <ShieldCheck size={20} className="shield-check-icon" />
        <div className="security-text">
          <strong>Bảo mật thanh toán chuẩn quốc tế</strong>
          <p>
            Mọi thông tin giao dịch được mã hóa an toàn theo tiêu chuẩn PCI-DSS Level 1 và SSL 256-bit. AERO không lưu trữ thông tin nhạy cảm của quý khách.
          </p>
        </div>
      </div>
    </div>
  );
}

