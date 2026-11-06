import React, { useEffect, useState } from 'react';
import { CheckCircle, Copy, Check, Printer, Home, ArrowRight } from 'lucide-react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import BoardingPassTicket from '../components/booking/BoardingPassTicket';
import { useBookingStore } from '../stores/useBookingStore';
import { useSearchStore } from '../stores/useSearchStore';
import { useToastStore } from '../stores/useToastStore';
import { navigate } from '../utils/navigation';
import './BookingResultPage.css';

export default function BookingResultPage() {
  const { bookingResult, passengers, passengerSeats, contactInfo, resetBooking } = useBookingStore();
  const { selectedFlight, departureDate, cabinClass } = useSearchStore();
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
    planeModel: 'Airbus A321 Neo',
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
      {/* 1. Mini Navbar: Hiển thị tiến trình 4 bước (Ẩn khi In) */}
      <BookingStepperHeader currentStep={4} />

      {/* 2. Container Nội dung xác nhận vé */}
      <div className="booking-result-main-container">
        {/* Banner chúc mừng (Ẩn khi In nhờ CSS no-print / @media print) */}
        <div className="result-success-hero-card no-print">
          <div className="hero-icon-ring">
            <CheckCircle size={48} className="hero-check-icon" />
          </div>
          <h1>Đặt vé máy bay thành công!</h1>
          <p className="hero-subtext">
            Giao dịch thanh toán đã được xử lý thành công. Vé điện tử (E-ticket) và Thẻ lên tàu bay đã được xuất và gửi tới email{' '}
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

        {/* THẺ LÊN TÀU BAY & VÉ ĐIỆN TỬ TIÊU CHUẨN HÀNG KHÔNG (BOARDING PASS) */}
        <BoardingPassTicket
          pnr={pnr}
          flight={flight}
          passengers={passengers}
          passengerSeats={passengerSeats}
          departureDate={departureDate}
          cabinClass={cabinClass}
          contactInfo={contactInfo}
          paymentDetails={{
            paymentMethod: paidMethod,
            transactionId,
            totalAmount,
          }}
        />

        {/* CÁC NÚT ĐIỀU HƯỚNG (Ẩn khi In) */}
        <div className="result-actions-strip no-print">
          <button type="button" className="btn btn-primary" onClick={handleGoHome}>
            <Home size={18} />
            <span>Về trang chủ</span>
          </button>

          <button type="button" className="btn btn-secondary print-btn" onClick={handlePrint}>
            <Printer size={18} />
            <span>In vé / Xuất PDF</span>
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
