import React, { useState } from 'react';
import { Plane, Copy, Check, FileDown, Luggage, Info, X } from 'lucide-react';
import { MOCK_BOOKINGS } from '../../data/accountMockData';
import { useToastStore } from '../../stores/useToastStore';
import './MyBookingSection.css';

export default function MyBookingSection() {
  const { showToast } = useToastStore();
  const [copiedPnr, setCopiedPnr] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);

  const handleCopyPnr = (pnr) => {
    navigator.clipboard.writeText(pnr);
    setCopiedPnr(pnr);
    showToast(`Đã sao chép mã đặt chỗ (PNR): ${pnr}`, 'success', 2500);
    setTimeout(() => setCopiedPnr(null), 2000);
  };

  const handleDownloadTicket = (pnr) => {
    showToast(`Đang tải vé điện tử (E-Ticket PDF) cho mã PNR: ${pnr}...`, 'info', 3000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Header Card */}
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">
              Vé máy bay đã đặt
            </h1>
            <p className="profile-section-subtitle">
              Danh sách các hành trình bay đã đặt thành công và hoàn tất thanh toán (Trạng thái: <b>COMPLETED</b>).
            </p>
          </div>
          <span className="status-badge success" style={{ fontSize: '0.78rem', padding: '6px 12px' }}>
            {MOCK_BOOKINGS.length} chuyến bay hoàn thành
          </span>
        </div>
      </div>

      {/* 2. List of Completed Booking Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {MOCK_BOOKINGS.map((bkg) => (
          <div key={bkg.id} className="booking-card">
            {/* Top Bar of the Boarding Pass */}
            <div className="booking-card-topbar">
              <div className="airline-badge-wrap">
                <div className="airline-code-badge">
                  {bkg.airlineCode}
                </div>
                <div>
                  <span className="airline-name">{bkg.airlineName}</span>
                  <span className="flight-number-sub">Số hiệu: {bkg.flightNumber}</span>
                </div>
                <span className="status-badge success">
                  COMPLETED
                </span>
              </div>

              {/* PNR Box */}
              <div className="booking-pnr-pill">
                <span className="booking-pnr-label">Mã PNR:</span>
                <span className="booking-pnr-code">
                  {bkg.pnr}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyPnr(bkg.pnr)}
                  title="Sao chép mã PNR"
                  className="copy-icon-btn"
                >
                  {copiedPnr === bkg.pnr ? (
                    <Check size={14} style={{ color: '#059669' }} />
                  ) : (
                    <Copy size={14} />
                  )}
                </button>
              </div>
            </div>

            {/* Flight Route Visual */}
            <div className="booking-card-body">
              <div className="flight-route-grid">
                {/* Departure */}
                <div className="flight-endpoint">
                  <div className="flight-time-large">
                    {bkg.departure.time}
                  </div>
                  <div className="flight-city-code">
                    <span>{bkg.departure.airportCode}</span>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}> · {bkg.departure.city}</span>
                  </div>
                  <div className="flight-airport-name">{bkg.departure.airportName}</div>
                  <div className="flight-gate-info">
                    {bkg.departure.date} · Ga {bkg.departure.terminal} (Cửa {bkg.departure.gate})
                  </div>
                </div>

                {/* Flight Duration Visualizer */}
                <div className="flight-visual-track">
                  <span className="flight-duration-label">{bkg.duration}</span>
                  <div className="flight-track-line-wrap">
                    <div style={{ width: '8px', height: '8px', borderRadius: '50%', border: '2px solid var(--primary)', background: '#ffffff' }} />
                    <div className="flight-track-line">
                      <Plane size={14} className="flight-track-plane-icon" />
                    </div>
                    <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--primary)' }} />
                  </div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#059669', background: '#ECFDF5', padding: '2px 8px', borderRadius: '9999px' }}>
                    Bay thẳng
                  </span>
                </div>

                {/* Arrival */}
                <div className="flight-endpoint right-aligned">
                  <div className="flight-time-large">
                    {bkg.arrival.time}
                  </div>
                  <div className="flight-city-code">
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{bkg.arrival.city} · </span>
                    <span>{bkg.arrival.airportCode}</span>
                  </div>
                  <div className="flight-airport-name">{bkg.arrival.airportName}</div>
                  <div className="flight-gate-info">
                    {bkg.arrival.date} · Ga {bkg.arrival.terminal} (Cửa {bkg.arrival.gate})
                  </div>
                </div>
              </div>

              {/* Passenger & In-flight Specs Strip */}
              <div className="flight-specs-strip">
                <div className="flight-specs-details">
                  <div className="flight-spec-item">
                    <span className="flight-spec-label">Hành khách:</span>
                    <span className="flight-spec-val">{bkg.passengerName}</span>
                  </div>
                  <div className="flight-spec-item">
                    <span className="flight-spec-label">Số ghế:</span>
                    <span className="flight-seat-tag">
                      {bkg.seatNumber}
                    </span>
                  </div>
                  <div className="flight-spec-item">
                    <span className="flight-spec-label">Hạng vé:</span>
                    <span className="flight-spec-val">{bkg.cabinClass}</span>
                  </div>
                  <div className="flight-spec-item">
                    <span className="flight-spec-label">Hành lý:</span>
                    <span className="flight-spec-val" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Luggage size={14} style={{ color: 'var(--text-light)' }} />
                      {bkg.baggage}
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => handleDownloadTicket(bkg.pnr)}
                    className="btn btn-outline"
                    style={{ padding: '8px 14px', fontSize: '0.78rem' }}
                  >
                    <FileDown size={15} style={{ color: 'var(--primary)' }} />
                    <span>Tải vé điện tử</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedBooking(bkg)}
                    className="btn btn-primary"
                    style={{ padding: '8px 16px', fontSize: '0.78rem' }}
                  >
                    <Info size={15} />
                    <span>Chi tiết chuyến bay</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 3. Detailed Flight Modal */}
      {selectedBooking && (
        <div className="profile-modal-overlay">
          <div className="profile-modal-box">
            <div className="profile-modal-header gradient">
              <div>
                <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#E0F2FE', fontWeight: 700 }}>Chi tiết hành trình</span>
                <h3 className="profile-modal-title" style={{ marginTop: '2px' }}>
                  {selectedBooking.airlineName} · {selectedBooking.flightNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="profile-modal-close-btn"
              >
                <X size={18} />
              </button>
            </div>

            <div className="profile-modal-body">
              <div style={{ padding: '12px 16px', background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Mã đặt chỗ (PNR):</span>
                  <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '1.1rem', color: 'var(--primary)' }}>{selectedBooking.pnr}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Số vé điện tử:</span>
                  <div style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--navy)' }}>{selectedBooking.ticketNumber}</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Tàu bay (Aircraft):</span>
                  <span style={{ fontWeight: 700, color: 'var(--navy)' }}>{selectedBooking.aircraft}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Chặng bay:</span>
                  <span style={{ fontWeight: 700, color: 'var(--navy)' }}>
                    {selectedBooking.departure.city} ({selectedBooking.departure.airportCode}) ➔ {selectedBooking.arrival.city} ({selectedBooking.arrival.airportCode})
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Ghế ngồi & Hạng vé:</span>
                  <span style={{ fontWeight: 800, color: 'var(--navy)' }}>
                    {selectedBooking.seatNumber} ({selectedBooking.cabinClass})
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Suất ăn trên chuyến bay:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{selectedBooking.meal}</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px' }}>
                <span style={{ fontWeight: 800, color: 'var(--navy)', fontSize: '0.9rem' }}>Tổng giá trị thanh toán:</span>
                <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--primary)' }}>
                  {selectedBooking.totalPrice.toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>

            <div className="profile-modal-footer">
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="btn btn-primary"
                style={{ fontSize: '0.8rem' }}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
