import React from 'react';
import { Plane, ArrowRight, ArrowLeft } from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import { useBookingStore } from '../../stores/useBookingStore';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import { isBirthDateValidForPassenger } from '../search/DatePickerPopover';
import './BookingPriceSummaryCard.css';

const AIRLINE_LOGOS = {
  VN: '/assets/logo/logo.png',
  HVN: '/assets/logo/logo.png',
  VJ: '/assets/logo/vj.svg',
  QH: '/assets/logo/bamboo.png',
};

const formatMoney = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  const num = typeof val === 'string' ? parseFloat(val) : val;
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
};

export default function BookingPriceSummaryCard() {
  const { selectedFlight, fromAirport, toAirport, departureDate, cabinClass } = useSearchStore();
  const { passengers, contactInfo, appliedVoucher } = useBookingStore();
  const showToast = useToastStore((state) => state.showToast);

  // Thông tin chuyến bay (fallback sang mock chuẩn nếu chưa chọn từ search)
  const flight = selectedFlight || {
    flightNumber: 'VJ-182',
    airline: { code: 'VJ', name: 'VietJet Air' },
    departure: { iataCode: fromAirport?.iataCode || 'SGN', city: fromAirport?.city || 'TP. Hồ Chí Minh', time: '22:40' },
    arrival: { iataCode: toAirport?.iataCode || 'HAN', city: toAirport?.city || 'Hà Nội', time: '00:50' },
    duration: '2 giờ 10 phút',
    prices: { economy: 1650000, business: 3500000 },
  };

  const airlineCode = (flight.airline?.code || flight.airlineCode || flight.flightNumber?.substring(0, 2) || 'VN').toUpperCase();
  const airlineName = flight.airline?.name || flight.airline || 'VietJet Air';
  const logoSrc = AIRLINE_LOGOS[airlineCode];

  const totalPassengers = Math.max(1, passengers.length);
  const isBusiness = cabinClass === 'BUSINESS';
  const singleTicketPrice = isBusiness
    ? (flight.prices?.business || 3500000)
    : (flight.prices?.economy || flight.priceEconomy || 1650000);

  const subtotalTickets = singleTicketPrice * totalPassengers;

  // Tính số tiền voucher được giảm
  let discountAmount = 0;
  if (appliedVoucher) {
    if (appliedVoucher.discountType === 'PERCENT') {
      discountAmount = Math.round((subtotalTickets * appliedVoucher.discountValue) / 100);
    } else {
      discountAmount = appliedVoucher.discountValue || 0;
    }
  }

  // Tổng tiền cuối cùng phải trả (KHÔNG có phí tax theo yêu cầu)
  const finalTotal = Math.max(0, subtotalTickets - discountAmount);

  // Xử lý chuyển sang bước Chọn ghế máy bay (/booking/seats)
  const handleProceedToSeats = () => {
    // 1. Kiểm tra thông tin liên hệ cơ bản
    if (!contactInfo.fullName?.trim() || !contactInfo.email?.trim() || !contactInfo.phone?.trim()) {
      showToast('Vui lòng hoàn tất thông tin liên hệ (Họ tên, SĐT, Email).', 'error');
      return;
    }

    // 2. Kiểm tra ĐÃ NHẬP ĐỦ THÔNG TIN SỐ LƯỢNG HÀNH KHÁCH (Người lớn đủ thông tin, Trẻ em/Em bé đủ họ tên, ngày sinh, giới tính)
    for (let i = 0; i < passengers.length; i++) {
      const pax = passengers[i];
      const paxTitle = `${pax.typeLabel} ${pax.number || (i + 1)}`;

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

      // Chỉ yêu cầu số CCCD / Hộ chiếu nếu là Người lớn
      if (pax.type === 'ADULT' && (!pax.identityDocument?.trim() || pax.identityDocument.trim().length < 6)) {
        showToast(`${paxTitle}: Vui lòng nhập số CCCD hoặc Hộ chiếu.`, 'error');
        return;
      }
    }

    // 3. Toàn bộ thông tin hợp lệ -> Chuyển sang Bước 2: Chọn ghế máy bay
    navigate('/booking/seats');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <aside className="booking-summary-sidebar">
      {/* 1. Card Tóm tắt chuyến bay */}
      <div className="summary-box flight-overview-box">
        <div className="summary-box-title">
          <h2>Tóm tắt chuyến đi</h2>
          <span className="cabin-badge-tag">
            {isBusiness ? 'Thương gia' : 'Phổ thông'}
          </span>
        </div>

        <div className="summary-airline-row">
          {logoSrc ? (
            // <div className="summary-airline-logo">
            //   <img src={logoSrc} alt={airlineName} />
            // </div>
            <div className="partner-logos">
              <span className="partner-logo-card">
                <img src={logoSrc} alt={airlineName} loading="lazy" />
              </span>
            </div>
          ) : (
            <div className="summary-airline-fallback">{airlineCode}</div>
          )}
          <div>
            <strong>{airlineName}</strong>
            <span className="summary-flight-code">({flight.flightNumber || 'VN---'})</span>
          </div>
        </div>

        <div className="summary-route-timeline">
          <div className="route-node">
            <span className="node-time">{flight.departure?.time || '22:40'}</span>
            <strong className="node-code">{flight.departure?.iataCode || fromAirport?.iataCode || 'SGN'}</strong>
            <span className="node-city">{flight.departure?.city || fromAirport?.city || 'TP. Hồ Chí Minh'}</span>
          </div>

          <div className="route-mid">
            <span className="route-duration">{flight.duration || '2h 10m'}</span>
            <div className="route-line-icon">
              <Plane size={24} />
            </div>
            <span className="route-direct-tag">Bay thẳng</span>
          </div>

          <div className="route-node text-right">
            <span className="node-time">{flight.arrival?.time || '00:50'}</span>
            <strong className="node-code">{flight.arrival?.iataCode || toAirport?.iataCode || 'HAN'}</strong>
            <span className="node-city">{flight.arrival?.city || toAirport?.city || 'Hà Nội'}</span>
          </div>
        </div>

        <div className="summary-flight-date">
          Khởi hành: <strong>{departureDate || 'Ngày mai'}</strong>
        </div>
      </div>

      {/* 2. Card Chi tiết giá thanh toán (Theo đúng yêu cầu: Số lượng vé + giá, giảm giá voucher, tổng tiền cuối cùng, KHÔNG CÓ TAX) */}
      <div className="summary-box price-calculation-box">
        <div className="summary-box-title">
          <h2>Chi tiết giá thanh toán</h2>
        </div>

        <div className="price-lines-list">
          {/* Hàng 1: Số lượng vé + giá */}
          <div className="price-line-row">
            <span>
              {totalPassengers}x Vé {isBusiness ? 'Thương gia' : 'Phổ thông'}
            </span>
            <strong className="price-line-val">{formatMoney(subtotalTickets)}</strong>
          </div>

          {/* Hàng 2: Giá voucher được giảm (nếu có) */}
          {appliedVoucher && (
            <div className="price-line-row discount-row">
              <div className="discount-code-label">
                <span>Giảm giá voucher</span>
                <span className="voucher-code-pill">({appliedVoucher.code})</span>
              </div>
              <strong className="discount-val">-{formatMoney(discountAmount)}</strong>
            </div>
          )}
        </div>

        {/* Hàng 3: Tổng tiền cuối cùng phải trả */}
        <div className="final-total-container">
          <div className="final-total-label">
            <h3>Tổng tiền phải trả:</h3>
            <span className="no-tax-note">(Giá cuối cùng, không phụ thu thêm)</span>
          </div>
          <div className="final-total-amount">
            {formatMoney(finalTotal)}
          </div>
        </div>

        {/* Nút hành động: Quay lại tìm kiếm & Tiếp tục chọn ghế */}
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

