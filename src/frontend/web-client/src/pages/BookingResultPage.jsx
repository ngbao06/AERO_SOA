import React, { useEffect, useState } from 'react';
import { CheckCircle, Plane, User, QrCode, Printer, Home, Copy, Check, ArrowRight } from 'lucide-react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import { useBookingStore } from '../stores/useBookingStore';
import { useSearchStore } from '../stores/useSearchStore';
import { useToastStore } from '../stores/useToastStore';
import { navigate } from '../utils/navigation';
import './BookingResultPage.css';

const formatVND = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  const num = typeof val === 'string' ? parseFloat(val) : val;
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
};

export default function BookingResultPage() {
  const { bookingResult, passengers, passengerSeats, contactInfo, resetBooking } = useBookingStore();
  const { selectedFlight, departureDate } = useSearchStore();
  const showToast = useToastStore((state) => state.showToast);

  const [copiedPnr, setCopiedPnr] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const pnr = bookingResult?.pnr || 'AERO88F9';
  const transactionId = bookingResult?.transactionId || 'AERO-TX-992144';
  const paidMethod = bookingResult?.paymentMethod || 'VNPAY-QR';
  const totalAmount = bookingResult?.totalAmount || 3300000;

  const flight = selectedFlight || {
    flightNumber: 'VN-210',
    airline: { name: 'Vietnam Airlines', code: 'VN' },
    departure: { city: 'TP. Hồ Chí Minh', iataCode: 'SGN', time: '22:40' },
    arrival: { city: 'Hà Nội', iataCode: 'HAN', time: '00:50' },
    duration: '2 giờ 10 phút',
  };

  const handleCopyPnr = () => {
    navigator.clipboard?.writeText(pnr);
    setCopiedPnr(true);
    showToast('Đã sao chép mã đặt chỗ (PNR).', 'success', 2000);
    setTimeout(() => setCopiedPnr(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleGoHome = () => {
    resetBooking();
    navigate('/');
  };

  return (
    <div className="booking-result-page-wrapper">
      {/* 1. Mini Navbar: Hiển thị tiến trình 4 bước (Bước 1, 2, 3: Đã xong, Bước 4: Hoàn tất) */}
      <BookingStepperHeader currentStep={4} />

      {/* 2. Container Nội dung xác nhận vé */}
      <div className="booking-result-main-container">
        {/* Banner chúc mừng */}
        <div className="result-success-hero-card">
          <div className="hero-icon-ring">
            <CheckCircle size={48} className="hero-check-icon" />
          </div>
          <h1>Đặt vé máy bay thành công!</h1>
          <p className="hero-subtext">
            Giao dịch thanh toán đã được xử lý thành công. Vé điện tử (E-ticket) đã được xuất và gửi tới email{' '}
            <strong>{contactInfo.email || 'nguyenvanan@gmail.com'}</strong>.
          </p>

          <div className="pnr-highlight-box">
            <span className="pnr-tag-label">MÃ ĐẶT CHỖ (PNR)</span>
            <div className="pnr-code-row">
              <span className="pnr-code-value">{pnr}</span>
              <button
                type="button"
                className="btn-copy-pnr"
                onClick={handleCopyPnr}
                title="Sao chép mã PNR"
              >
                {copiedPnr ? <Check size={16} className="text-success" /> : <Copy size={16} />}
                <span>{copiedPnr ? 'Đã chép' : 'Sao chép'}</span>
              </button>
            </div>
            <span className="pnr-hint">Dùng mã này để làm thủ tục trực tuyến hoặc tại quầy sân bay</span>
          </div>
        </div>

        {/* THẺ VÉ ĐIỆN TỬ (E-TICKET DETAILS) */}
        <div className="e-ticket-card">
          {/* Header vé */}
          <div className="e-ticket-header">
            <div className="airline-brand-info">
              <span className="airline-dot" />
              <strong>{flight.airline?.name || 'Vietnam Airlines'} • {flight.flightNumber || 'VN-210'}</strong>
            </div>
            <span className="ticket-status-badge">ĐÃ XUẤT VÉ (ISSUED)</span>
          </div>

          {/* Lộ trình bay */}
          <div className="e-ticket-flight-body">
            <div className="flight-route-visual">
              <div className="airport-col">
                <span className="airport-time">{flight.departure?.time || '22:40'}</span>
                <span className="airport-iata">{flight.departure?.iataCode || 'SGN'}</span>
                <span className="airport-city">{flight.departure?.city || 'TP. Hồ Chí Minh'}</span>
              </div>

              <div className="flight-arrow-col">
                <span className="flight-duration">{flight.duration || '2h 10m'}</span>
                <div className="route-arrow-line">
                  <Plane size={16} className="route-flight-icon" />
                </div>
                <span className="flight-type-note">Bay thẳng</span>
              </div>

              <div className="airport-col">
                <span className="airport-time">{flight.arrival?.time || '00:50'}</span>
                <span className="airport-iata">{flight.arrival?.iataCode || 'HAN'}</span>
                <span className="airport-city">{flight.arrival?.city || 'Hà Nội'}</span>
              </div>
            </div>

            <div className="flight-date-tag">
              Ngày bay:{' '}
              <strong>
                {departureDate
                  ? new Date(departureDate).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
                  : 'Thứ Năm, 24/10/2026'}
              </strong>{' '}
              • Tàu bay Airbus A321
            </div>
          </div>

          {/* Danh sách hành khách & Chỗ ngồi */}
          <div className="e-ticket-passengers-list">
            <div className="section-label">Danh sách hành khách & Vị trí ghế ngồi:</div>
            <div className="passengers-cards-grid">
              {passengers.map((pax, index) => {
                const seat = passengerSeats[pax.id];
                const paxName = pax.firstName ? `${pax.lastName} ${pax.firstName}` : `Hành khách ${index + 1}`;
                return (
                  <div key={pax.id || index} className="pax-ticket-box">
                    <div className="pax-name-row">
                      <User size={15} className="pax-avatar-icon" />
                      <strong>{paxName}</strong>
                    </div>
                    <div className="pax-seat-row">
                      <span>Chỗ ngồi:</span>
                      <span className="seat-code-highlight">{seat?.seatCode || '12A'}</span>
                      {seat?.desc && <span className="seat-note">({seat.desc})</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chi tiết thanh toán */}
          <div className="e-ticket-payment-details">
            <div className="payment-meta-row">
              <span className="meta-label">Phương thức thanh toán:</span>
              <span className="meta-val"><strong>{paidMethod}</strong></span>
            </div>
            <div className="payment-meta-row">
              <span className="meta-label">Mã giao dịch cổng thanh toán:</span>
              <span className="meta-val code">{transactionId}</span>
            </div>
            <div className="payment-meta-row">
              <span className="meta-label">Tổng tiền đã thanh toán (Không có thuế):</span>
              <span className="meta-val total-amount">{formatVND(totalAmount)}</span>
            </div>
            <div className="payment-meta-row">
              <span className="meta-label">Trạng thái:</span>
              <span className="meta-val text-success"><strong>Thành công • Đã xác nhận</strong></span>
            </div>
          </div>

          {/* E-Ticket QR Code Footer */}
          <div className="e-ticket-qr-footer">
            <div className="qr-preview-box">
              <QrCode size={64} className="qr-symbol" />
              <span>Quét mã tại quầy Check-in sân bay</span>
            </div>
            <div className="e-ticket-footer-text">
              <p>Quý khách vui lòng có mặt tại sân bay trước giờ khởi hành ít nhất <strong>90 phút</strong> đối với chuyến bay nội địa.</p>
              <p>Hành lý xách tay tiêu chuẩn: 1 kiện 07kg/khách.</p>
            </div>
          </div>
        </div>

        {/* CÁC NÚT ĐIỀU HƯỚNG */}
        <div className="result-actions-strip">
          <button type="button" className="btn btn-primary" onClick={handleGoHome}>
            <Home size={18} />
            <span>Về trang chủ</span>
          </button>

          <button type="button" className="btn btn-secondary" onClick={handlePrint}>
            <Printer size={18} />
            <span>In vé / Tải PDF</span>
          </button>

          <button type="button" className="btn btn-secondary" onClick={() => navigate('/mybooking')}>
            <span>Quản lý đặt chỗ</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

