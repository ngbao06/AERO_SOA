import React, { useState, useEffect } from 'react';
import { Plane, Copy, Check, FileDown, Info, X, Loader2, Printer } from 'lucide-react';
import { bookingApi } from '../../api/bookingApi';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import BoardingPassTicket from '../booking/BoardingPassTicket';
import './MyBookingSection.css';

export default function MyBookingSection() {
  const { showToast } = useToastStore();
  const [copiedPnr, setCopiedPnr] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [ticketModalBooking, setTicketModalBooking] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    const fetchBookings = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await bookingApi.getMyBookings({ page: 1, pageSize: 20 });
        const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
        if (isMounted) {
          setBookings(items);
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Không thể tải danh sách đơn đặt chỗ.');
          setBookings([]);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchBookings();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleCopyPnr = (pnr) => {
    if (!pnr) return;
    navigator.clipboard.writeText(pnr);
    setCopiedPnr(pnr);
    showToast(`Đã sao chép mã đặt chỗ (PNR): ${pnr}`, 'success', 2500);
    setTimeout(() => setCopiedPnr(null), 2000);
  };

  const buildTicketData = (bkg) => {
    if (!bkg) return null;
    const paxList =
      Array.isArray(bkg.passengers) && bkg.passengers.length > 0
        ? bkg.passengers.map((p, idx) => ({
            id: p.id || `pax-${idx}`,
            firstName: p.fullName ? p.fullName.split(' ').slice(1).join(' ') : 'Văn An',
            lastName: p.fullName ? p.fullName.split(' ')[0] : 'Nguyễn',
            title: 'MR',
          }))
        : [{ id: 'pax-1', firstName: 'Văn An', lastName: 'Nguyễn', title: 'MR' }];

    const tickets = Array.isArray(bkg.tickets) ? bkg.tickets : [];
    const paxSeats = {};
    paxList.forEach((p, idx) => {
      const ticket = tickets[idx];
      const seatNum =
        ticket?.seatNumber ||
        (Array.isArray(bkg.passengers) && bkg.passengers[idx]?.seatNumber) ||
        `${12 + idx}A`;
      paxSeats[p.id] = { seatCode: seatNum, desc: ticket?.cabinClass || 'Tiêu chuẩn' };
    });

    const flightData = {
      flightNumber: bkg.flightNumber || bkg.flightId || 'VN-210',
      airline: {
        name: bkg.airlineName || 'Vietnam Airlines',
        code: (bkg.flightNumber || 'VN').slice(0, 2),
      },
      departure: {
        city: bkg.departureCity || 'TP. Hồ Chí Minh',
        iataCode: bkg.departureAirportCode || 'SGN',
        time: bkg.departureTime
          ? new Date(bkg.departureTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
          : '08:00',
      },
      arrival: {
        city: bkg.arrivalCity || 'Hà Nội',
        iataCode: bkg.arrivalAirportCode || 'HAN',
        time: bkg.arrivalTime
          ? new Date(bkg.arrivalTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
          : '10:05',
      },
      duration: '2h 05m',
      planeModel: 'Airbus A321 Neo',
    };

    return { paxList, paxSeats, flightData };
  };

  const handleDownloadTicket = (bkg) => {
    setTicketModalBooking(bkg);
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'CONFIRMED':
        return <span className="status-badge success">CONFIRMED</span>;
      case 'PENDING_PAYMENT':
        return <span className="status-badge pending" style={{ background: '#FEF3C7', color: '#B45309' }}>PENDING_PAYMENT</span>;
      case 'CANCELLED':
      case 'EXPIRED':
        return <span className="status-badge failed" style={{ background: '#FEE2E2', color: '#B91C1C' }}>{status}</span>;
      default:
        return <span className="status-badge info">{status || 'UNKNOWN'}</span>;
    }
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
              Danh sách các hành trình bay và đơn đặt chỗ của bạn tại hệ thống AERO_SOA.
            </p>
          </div>
          <span className="status-badge success" style={{ fontSize: '0.78rem', padding: '6px 12px' }}>
            {bookings.length} đơn đặt chỗ
          </span>
        </div>
      </div>

      {/* 2. Loading / Error / Empty States */}
      {isLoading ? (
        <div className="profile-section-card" style={{ textAlign: 'center', padding: '40px' }}>
          <Loader2 size={32} className="animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 12px' }} />
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Đang nạp danh sách chuyến bay của bạn...</p>
        </div>
      ) : error ? (
        <div className="profile-section-card" style={{ textAlign: 'center', padding: '36px' }}>
          <p style={{ color: '#B91C1C', fontWeight: 600, marginBottom: '8px' }}>{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn btn-outline"
            style={{ fontSize: '0.8rem', padding: '8px 16px', margin: '0 auto' }}
          >
            Thử lại
          </button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="profile-section-card" style={{ textAlign: 'center', padding: '48px 20px' }}>
          <Plane size={44} style={{ color: 'var(--text-muted)', margin: '0 auto 14px', opacity: 0.5 }} />
          <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy)', marginBottom: '6px' }}>
            Bạn chưa có đơn đặt vé nào
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', maxWidth: '420px', margin: '0 auto 18px' }}>
            Khám phá hàng trăm chuyến bay nội địa và quốc tế với giá ưu đãi đặc quyền ngay hôm nay!
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="btn btn-primary"
            style={{ fontSize: '0.85rem', padding: '10px 22px', margin: '0 auto' }}
          >
            Tìm chuyến bay ngay
          </button>
        </div>
      ) : (
        /* 3. List of Real Booking Cards */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {bookings.map((bkg) => {
            const bId = bkg.bookingId || bkg.id;
            const pnr = bkg.pnr || 'Chưa có PNR';
            const total = Number(bkg.totalAmount || bkg.totalPrice || 0);
            const status = bkg.status || 'PENDING_PAYMENT';
            const paxList = Array.isArray(bkg.passengers) ? bkg.passengers : [];
            const tickets = Array.isArray(bkg.tickets) ? bkg.tickets : [];
            const seatList = paxList.map((p) => p.seatNumber).filter(Boolean).concat(tickets.map((t) => t.seatNumber).filter(Boolean));
            const primarySeat = seatList[0] || 'Chưa gán ghế';

            return (
              <div key={bId} className="booking-card">
                {/* Top Bar of the Boarding Pass */}
                <div className="booking-card-topbar">
                  <div className="airline-badge-wrap">
                    <div className="airline-code-badge">
                      {bkg.flightNumber ? bkg.flightNumber.substring(0, 2) : 'VN'}
                    </div>
                    <div>
                      <span className="airline-name">{bkg.airlineName || 'Hãng hàng không'}</span>
                      <span className="flight-number-sub">Chuyến bay: {bkg.flightNumber || bkg.flightId || 'N/A'}</span>
                    </div>
                    {getStatusBadge(status)}
                  </div>

                  {/* PNR Box */}
                  <div className="booking-pnr-pill">
                    <span className="booking-pnr-label">Mã PNR:</span>
                    <span className="booking-pnr-code">{pnr}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyPnr(pnr)}
                      title="Sao chép mã PNR"
                      className="copy-icon-btn"
                    >
                      {copiedPnr === pnr ? (
                        <Check size={14} style={{ color: '#059669' }} />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Booking Body Details */}
                <div className="booking-card-body">
                  <div className="flight-route-grid">
                    <div className="flight-endpoint">
                      <div className="flight-time-large">
                        {bkg.departureTime ? new Date(bkg.departureTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '08:00'}
                      </div>
                      <div className="flight-city-code">
                        <span>{bkg.departureAirportCode || 'SGN'}</span>
                        <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}> · {bkg.departureCity || 'Khởi hành'}</span>
                      </div>
                      <div className="flight-gate-info">
                        {bkg.createdAt ? new Date(bkg.createdAt).toLocaleDateString('vi-VN') : 'Hôm nay'}
                      </div>
                    </div>

                    <div className="flight-visual-track">
                      <span className="flight-duration-label">Chuyến bay thẳng</span>
                      <div className="flight-track-line-wrap">
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', border: '2px solid var(--primary)', background: '#ffffff' }} />
                        <div className="flight-track-line">
                          <Plane size={14} className="flight-track-plane-icon" />
                        </div>
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--primary)' }} />
                      </div>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#059669', background: '#ECFDF5', padding: '2px 8px', borderRadius: '9999px' }}>
                        {status}
                      </span>
                    </div>

                    <div className="flight-endpoint right-aligned">
                      <div className="flight-time-large">
                        {bkg.arrivalTime ? new Date(bkg.arrivalTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '10:05'}
                      </div>
                      <div className="flight-city-code">
                        <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{bkg.arrivalCity || 'Điểm đến'} · </span>
                        <span>{bkg.arrivalAirportCode || 'HAN'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Passenger & Specs Strip */}
                  <div className="flight-specs-strip">
                    <div className="flight-specs-details">
                      <div className="flight-spec-item">
                        <span className="flight-spec-label">Hành khách:</span>
                        <span className="flight-spec-val">
                          {paxList.length > 0 ? paxList.map((p) => p.fullName).join(', ') : '1 Hành khách'}
                        </span>
                      </div>
                      <div className="flight-spec-item">
                        <span className="flight-spec-label">Số ghế:</span>
                        <span className="flight-seat-tag">{primarySeat}</span>
                      </div>
                      <div className="flight-spec-item">
                        <span className="flight-spec-label">Tổng thanh toán:</span>
                        <span className="flight-spec-val" style={{ color: 'var(--primary)', fontWeight: 800 }}>
                          {total.toLocaleString('vi-VN')} ₫
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => handleDownloadTicket(bkg)}
                        className="btn btn-outline"
                        style={{ padding: '8px 14px', fontSize: '0.78rem' }}
                      >
                        <FileDown size={15} style={{ color: 'var(--primary)' }} />
                        <span>Xem &amp; In vé điện tử</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedBooking(bkg)}
                        className="btn btn-primary"
                        style={{ padding: '8px 16px', fontSize: '0.78rem' }}
                      >
                        <Info size={15} />
                        <span>Chi tiết</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Detailed Flight Modal */}
      {selectedBooking && (
        <div className="profile-modal-overlay">
          <div className="profile-modal-box">
            <div className="profile-modal-header gradient">
              <div>
                <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#E0F2FE', fontWeight: 700 }}>
                  Chi tiết đơn đặt vé
                </span>
                <h3 className="profile-modal-title" style={{ marginTop: '2px' }}>
                  PNR: {selectedBooking.pnr || 'N/A'}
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
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Trạng thái:</span>
                  <div style={{ fontWeight: 700, color: 'var(--navy)' }}>{selectedBooking.status}</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Mã Booking ID:</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 600, fontSize: '0.8rem' }}>{selectedBooking.bookingId || selectedBooking.id}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Mã Chuyến bay:</span>
                  <span style={{ fontWeight: 700, color: 'var(--navy)' }}>{selectedBooking.flightId || 'N/A'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Thời gian tạo:</span>
                  <span style={{ fontWeight: 600 }}>{selectedBooking.createdAt ? new Date(selectedBooking.createdAt).toLocaleString('vi-VN') : 'N/A'}</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px' }}>
                <span style={{ fontWeight: 800, color: 'var(--navy)', fontSize: '0.9rem' }}>Tổng thanh toán:</span>
                <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--primary)' }}>
                  {Number(selectedBooking.totalAmount || 0).toLocaleString('vi-VN')} ₫
                </span>
              </div>
            </div>

            <div className="profile-modal-footer">
              <button
                type="button"
                onClick={() => {
                  const bkgToView = selectedBooking;
                  setSelectedBooking(null);
                  setTicketModalBooking(bkgToView);
                }}
                className="btn btn-outline"
                style={{ fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Printer size={15} />
                <span>Xem &amp; In vé điện tử</span>
              </button>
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

      {/* 5. Modal Xem và In Thẻ Lên Tàu Bay (Boarding Pass & E-Ticket) */}
      {ticketModalBooking && (() => {
        const ticketData = buildTicketData(ticketModalBooking);
        return (
          <div className="profile-modal-overlay">
            <div className="profile-modal-box ticket-modal-box">
              <div className="profile-modal-header gradient">
                <div>
                  <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#E0F2FE', fontWeight: 700 }}>
                    Thẻ lên tàu bay &amp; Vé điện tử
                  </span>
                  <h3 className="profile-modal-title" style={{ marginTop: '2px' }}>
                    Mã đặt chỗ (PNR): {ticketModalBooking.pnr}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setTicketModalBooking(null)}
                  className="profile-modal-close-btn"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="ticket-modal-body">
                <BoardingPassTicket
                  pnr={ticketModalBooking.pnr}
                  flight={ticketData.flightData}
                  passengers={ticketData.paxList}
                  passengerSeats={ticketData.paxSeats}
                  departureDate={ticketModalBooking.departureTime || ticketModalBooking.createdAt}
                  cabinClass={ticketModalBooking.cabinClass || 'ECONOMY'}
                  paymentDetails={{
                    paymentMethod: ticketModalBooking.paymentMethod || 'VNPAY-QR',
                    transactionId: ticketModalBooking.paymentId || 'AERO-TX-992144',
                    totalAmount: ticketModalBooking.totalAmount,
                  }}
                />
              </div>

              <div className="profile-modal-footer">
                <button
                  type="button"
                  onClick={() => setTicketModalBooking(null)}
                  className="btn btn-outline"
                  style={{ fontSize: '0.82rem' }}
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn btn-primary"
                  style={{ fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Printer size={16} />
                  <span>In vé / Xuất PDF</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
