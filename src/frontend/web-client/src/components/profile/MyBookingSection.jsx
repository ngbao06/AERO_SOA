import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  Copy,
  CreditCard,
  Info,
  Plane,
  RefreshCw,
  Ticket,
  X,
} from 'lucide-react';
import { bookingApi } from '../../api/bookingApi';
import { flightApi } from '../../api/flightApi';
import { useBookingStore } from '../../stores/useBookingStore';
import { useSearchStore } from '../../stores/useSearchStore';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './MyBookingSection.css';

const STATUS_META = {
  CONFIRMED: { label: 'Đã xác nhận', badgeClass: 'success' },
  PENDING_PAYMENT: { label: 'Chờ thanh toán', badgeClass: 'pending' },
  PAYMENT_FAILED: { label: 'Thanh toán lỗi', badgeClass: 'failed' },
  EXPIRED: { label: 'Hết hạn giữ chỗ', badgeClass: 'neutral' },
  CANCELLED: { label: 'Đã hủy', badgeClass: 'failed' },
};

const formatDateTimeParts = (iso) => {
  if (!iso) return { time: '--:--', date: '—' };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { time: '--:--', date: String(iso) };
  return {
    time: new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(date),
    date: new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date),
  };
};

const computeDuration = (depIso, arrIso) => {
  if (!depIso || !arrIso) return 'Bay thẳng';
  const start = new Date(depIso).getTime();
  const end = new Date(arrIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 'Bay thẳng';
  const mins = Math.round((end - start) / 60000);
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
};

const formatCurrency = (val) => `${(Number(val) || 0).toLocaleString('vi-VN')} ₫`;

export default function MyBookingSection() {
  const showToast = useToastStore((state) => state.showToast);
  const setBookingSession = useBookingStore((state) => state.setBookingSession);
  const setSelectedFlight = useSearchStore((state) => state.setSelectedFlight);

  const [bookings, setBookings] = useState([]);
  const [ticketsByBooking, setTicketsByBooking] = useState({});
  const [flightsById, setFlightsById] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [copiedPnr, setCopiedPnr] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('Hành khách thay đổi kế hoạch bay');
  const [isCancelling, setIsCancelling] = useState(false);

  const copyTimerRef = useRef(null);

  const loadBookingsData = useCallback(async ({ notifyOnError = false } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const [bookingsRes, ticketsRes] = await Promise.all([
        bookingApi.getBookings({ page: 1, pageSize: 50 }),
        bookingApi.getMyTickets({ page: 1, pageSize: 50 }).catch(() => ({ items: [] })),
      ]);

      const bookingItems = Array.isArray(bookingsRes) ? bookingsRes : bookingsRes?.items || [];
      const ticketItems = Array.isArray(ticketsRes) ? ticketsRes : ticketsRes?.items || [];

      const ticketMap = {};
      ticketItems.forEach((tk) => {
        if (!tk?.bookingId) return;
        if (!ticketMap[tk.bookingId]) ticketMap[tk.bookingId] = [];
        ticketMap[tk.bookingId].push(tk);
      });

      const uniqueFlightIds = Array.from(
        new Set(bookingItems.map((b) => b.flightId).filter(Boolean))
      );

      const flightResults = await Promise.allSettled(
        uniqueFlightIds.map((id) => flightApi.getFlightById(id))
      );

      const flightMap = {};
      uniqueFlightIds.forEach((id, idx) => {
        if (flightResults[idx]?.status === 'fulfilled' && flightResults[idx].value) {
          flightMap[id] = flightResults[idx].value;
        }
      });

      setBookings(bookingItems);
      setTicketsByBooking(ticketMap);
      setFlightsById(flightMap);
    } catch (err) {
      const msg = err?.message || 'Không thể tải danh sách vé đã đặt.';
      setBookings([]);
      setError(msg);
      if (notifyOnError) {
        showToast(msg, 'error', 3500);
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadBookingsData();
  }, [loadBookingsData]);

  useEffect(() => () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
  }, []);

  const getMergedTickets = useCallback((booking) => {
    const embedded = Array.isArray(booking.tickets) ? booking.tickets : [];
    const fetched = ticketsByBooking[booking.id] || [];
    const byId = new Map();
    [...embedded, ...fetched].forEach((tk) => {
      const key = tk.id || tk.ticketId || tk.seatNumber;
      if (!key) return;
      const existing = byId.get(key) || {};
      byId.set(key, { ...existing, ...tk });
    });
    return Array.from(byId.values());
  }, [ticketsByBooking]);

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'ALL') return bookings;
    return bookings.filter((b) => b.status === statusFilter);
  }, [bookings, statusFilter]);

  const confirmedCount = useMemo(
    () => bookings.filter((b) => b.status === 'CONFIRMED').length,
    [bookings]
  );

  const handleCopyPnr = async (pnr) => {
    if (!pnr) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(pnr);
      }
      setCopiedPnr(pnr);
      showToast(`Đã sao chép mã đặt chỗ (PNR): ${pnr}`, 'success', 2500);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedPnr(null), 2000);
    } catch {
      showToast('Không thể sao chép mã PNR.', 'error', 2500);
    }
  };

  const handlePayNow = (booking, flight) => {
    setBookingSession({
      bookingId: booking.id,
      sagaId: booking.sagaId,
      subtotalAmount: booking.subtotalAmount,
      discountAmount: booking.discountAmount,
      expiresAt: booking.paymentDeadline || booking.expiresAt,
    });
    if (flight) {
      setSelectedFlight({
        id: flight.id,
        flightNumber: flight.flightNumber,
        airline: flight.airline || { code: flight.flightNumber?.slice(0, 2) || 'VN', name: 'AERO Partner' },
        departure: flight.departureAirport || { iataCode: '---', city: '', time: '' },
        arrival: flight.arrivalAirport || { iataCode: '---', city: '', time: '' },
        prices: {
          economy: Number(flight.basePriceEconomy || 0),
          business: Number(flight.basePriceBusiness || 0),
        },
      });
    }
    navigate('/booking/payment');
  };

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    const reason = cancelReason.trim() || 'Passenger requested cancellation';

    setIsCancelling(true);
    try {
      await bookingApi.cancelBooking(cancelTarget.id, reason);
      showToast(
        'Đã gửi yêu cầu hủy đặt chỗ. Hệ thống đang thực hiện bồi hoàn Saga (nhả ghế / hoàn tiền nếu đã thanh toán).',
        'success',
        4500
      );
      setCancelTarget(null);
      await loadBookingsData();
    } catch (err) {
      showToast(err?.message || 'Không thể hủy đặt chỗ này.', 'error', 4000);
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="mybooking-stack">
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">Vé máy bay đã đặt</h1>
            <p className="profile-section-subtitle">
              Quản lý toàn bộ đặt chỗ và vé điện tử thực tế từ Booking &amp; Seat Service.
            </p>
          </div>
          <div className="mybooking-header-right">
            <span className="status-badge success">
              {confirmedCount} đơn đã xác nhận
            </span>
            <button
              type="button"
              className="btn btn-outline mybooking-refresh-btn"
              onClick={() => loadBookingsData({ notifyOnError: true })}
              disabled={loading}
            >
              <RefreshCw size={15} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        <div className="profile-tab-pills">
          {[
            { id: 'ALL', label: `Tất cả (${bookings.length})` },
            { id: 'CONFIRMED', label: 'Đã xác nhận' },
            { id: 'PENDING_PAYMENT', label: 'Chờ thanh toán' },
            { id: 'CANCELLED', label: 'Đã hủy' },
            { id: 'EXPIRED', label: 'Hết hạn' },
            { id: 'PAYMENT_FAILED', label: 'Thanh toán lỗi' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`profile-tab-pill ${statusFilter === tab.id ? 'active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="mybooking-state-box" aria-busy="true">
          <p>Đang tải danh sách đặt chỗ và vé điện tử...</p>
        </div>
      )}

      {!loading && error && (
        <div className="mybooking-state-box error" role="alert">
          <AlertCircle size={24} />
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => loadBookingsData({ notifyOnError: true })}
          >
            <RefreshCw size={15} />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {!loading && !error && filteredBookings.length === 0 && (
        <div className="mybooking-state-box">
          <Ticket size={28} />
          <h3>Chưa có đặt chỗ nào phù hợp</h3>
          <p>
            {bookings.length === 0
              ? 'Bạn chưa có lịch sử đặt vé nào trên hệ thống. Hãy tìm chuyến bay phù hợp để bắt đầu hành trình.'
              : 'Không có đặt chỗ nào ở trạng thái đã chọn.'}
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => (bookings.length === 0 ? navigate('/flights/search/1') : setStatusFilter('ALL'))}
          >
            {bookings.length === 0 ? 'Tìm chuyến bay ngay' : 'Xem tất cả đặt chỗ'}
          </button>
        </div>
      )}

      {!loading && !error && filteredBookings.length > 0 && (
        <div className="mybooking-stack">
          {filteredBookings.map((bkg) => {
            const flight = flightsById[bkg.flightId] || null;
            const mergedTickets = getMergedTickets(bkg);
            const primaryPnr = mergedTickets.find((t) => t.pnrCode)?.pnrCode || null;
            const airlineCode = (flight?.airline?.code || flight?.flightNumber?.slice(0, 2) || 'AE').toUpperCase();
            const airlineName = flight?.airline?.name || 'Chuyến bay AERO';
            const flightNumber = flight?.flightNumber || bkg.flightId.slice(0, 8);

            const depParts = formatDateTimeParts(flight?.departureTime);
            const arrParts = formatDateTimeParts(flight?.arrivalTime);
            const depIata = flight?.departureAirport?.iataCode || '—';
            const arrIata = flight?.arrivalAirport?.iataCode || '—';
            const depCity = flight?.departureAirport?.city || 'Điểm đi';
            const arrCity = flight?.arrivalAirport?.city || 'Điểm đến';

            const statusMeta = STATUS_META[bkg.status] || { label: bkg.status, badgeClass: 'neutral' };
            const canCancel = bkg.status === 'PENDING_PAYMENT' || bkg.status === 'CONFIRMED';

            return (
              <div key={bkg.id} className="booking-card">
                <div className="booking-card-topbar">
                  <div className="airline-badge-wrap">
                    <div className="airline-code-badge">{airlineCode}</div>
                    <div>
                      <span className="airline-name">{airlineName}</span>
                      <span className="flight-number-sub">Số hiệu: {flightNumber}</span>
                    </div>
                    <span className={`status-badge ${statusMeta.badgeClass}`}>
                      {statusMeta.label} ({bkg.status})
                    </span>
                  </div>

                  {primaryPnr ? (
                    <div className="booking-pnr-pill">
                      <span className="booking-pnr-label">Mã PNR:</span>
                      <span className="booking-pnr-code">{primaryPnr}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyPnr(primaryPnr)}
                        title="Sao chép mã PNR"
                        aria-label={`Sao chép mã PNR ${primaryPnr}`}
                        className="copy-icon-btn"
                      >
                        {copiedPnr === primaryPnr ? (
                          <Check size={14} className="copy-check-icon" />
                        ) : (
                          <Copy size={14} />
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="booking-pnr-pill">
                      <span className="booking-pnr-label">Booking ID:</span>
                      <span className="booking-pnr-code">{bkg.id.slice(0, 8)}</span>
                    </div>
                  )}
                </div>

                <div className="booking-card-body">
                  <div className="flight-route-grid">
                    <div className="flight-endpoint">
                      <div className="flight-time-large">{depParts.time}</div>
                      <div className="flight-city-code">
                        <span>{depIata}</span>
                        <span className="flight-city-sub"> · {depCity}</span>
                      </div>
                      <div className="flight-airport-name">
                        {flight?.departureAirport?.name || 'Sân bay khởi hành'}
                      </div>
                      <div className="flight-gate-info">{depParts.date}</div>
                    </div>

                    <div className="flight-visual-track">
                      <span className="flight-duration-label">
                        {computeDuration(flight?.departureTime, flight?.arrivalTime)}
                      </span>
                      <div className="flight-track-line-wrap">
                        <div className="track-dot-open" />
                        <div className="flight-track-line">
                          <Plane size={14} className="flight-track-plane-icon" />
                        </div>
                        <div className="track-dot-filled" />
                      </div>
                      <span className="track-direct-pill">Bay thẳng</span>
                    </div>

                    <div className="flight-endpoint right-aligned">
                      <div className="flight-time-large">{arrParts.time}</div>
                      <div className="flight-city-code">
                        <span className="flight-city-sub">{arrCity} · </span>
                        <span>{arrIata}</span>
                      </div>
                      <div className="flight-airport-name">
                        {flight?.arrivalAirport?.name || 'Sân bay đến'}
                      </div>
                      <div className="flight-gate-info">{arrParts.date}</div>
                    </div>
                  </div>

                  <div className="flight-specs-strip">
                    <div className="flight-specs-details">
                      <div className="flight-spec-item">
                        <span className="flight-spec-label">Số vé / Ghế:</span>
                        <span className="flight-spec-val">
                          {mergedTickets.length > 0
                            ? mergedTickets.map((t) => `${t.seatNumber || '—'} (${t.status})`).join(', ')
                            : 'Chưa có vé'}
                        </span>
                      </div>
                      <div className="flight-spec-item">
                        <span className="flight-spec-label">Tổng thanh toán:</span>
                        <span className="flight-spec-val">{formatCurrency(bkg.totalAmount)}</span>
                      </div>
                      {Number(bkg.discountAmount) > 0 && (
                        <div className="flight-spec-item">
                          <span className="flight-spec-label">Giảm giá Voucher:</span>
                          <span className="flight-spec-val">-{formatCurrency(bkg.discountAmount)}</span>
                        </div>
                      )}
                    </div>

                    <div className="mybooking-actions-row">
                      {bkg.status === 'PENDING_PAYMENT' && (
                        <button
                          type="button"
                          onClick={() => handlePayNow(bkg, flight)}
                          className="btn btn-accent mybooking-action-btn"
                        >
                          <CreditCard size={15} />
                          <span>Thanh toán ngay</span>
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(bkg);
                            setCancelReason('Hành khách thay đổi kế hoạch bay');
                          }}
                          className="btn btn-outline mybooking-cancel-btn"
                        >
                          <Ban size={15} />
                          <span>Hủy đặt chỗ</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedBooking({ booking: bkg, flight, tickets: mergedTickets })}
                        className="btn btn-primary mybooking-action-btn"
                      >
                        <Info size={15} />
                        <span>Chi tiết vé</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      {selectedBooking && (
        <div className="profile-modal-overlay" onClick={() => setSelectedBooking(null)}>
          <div className="profile-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="profile-modal-header gradient">
              <div>
                <span className="modal-eyebrow">Chi tiết đặt chỗ</span>
                <h3 className="profile-modal-title">
                  {selectedBooking.flight?.airline?.name || 'AERO'} ·{' '}
                  {selectedBooking.flight?.flightNumber || selectedBooking.booking.flightId.slice(0, 8)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="profile-modal-close-btn"
                aria-label="Đóng chi tiết đặt chỗ"
              >
                <X size={18} />
              </button>
            </div>

            <div className="profile-modal-body">
              <div className="booking-modal-summary-grid">
                <div>
                  <span className="modal-meta-label">Mã Booking</span>
                  <div className="modal-mono-val">{selectedBooking.booking.id}</div>
                </div>
                <div>
                  <span className="modal-meta-label">Saga ID</span>
                  <div className="modal-mono-val">{selectedBooking.booking.sagaId || '—'}</div>
                </div>
              </div>

              <div className="booking-modal-tickets-list">
                <div className="modal-meta-label">Danh sách vé điện tử ({selectedBooking.tickets.length})</div>
                {selectedBooking.tickets.map((tk, idx) => (
                  <div key={tk.id || idx} className="booking-modal-ticket-row">
                    <div>
                      <strong>Ghế {tk.seatNumber || '—'}</strong> · {tk.cabinClass || 'ECONOMY'}
                      <div className="modal-ticket-sub">
                        PNR: <code>{tk.pnrCode || '—'}</code> · Trạng thái: <strong>{tk.status}</strong>
                      </div>
                    </div>
                    {tk.issuedAt && (
                      <span className="modal-ticket-date">
                        Phát hành: {formatDateTimeParts(tk.issuedAt).date}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="booking-modal-price-breakdown">
                <div className="booking-modal-price-row">
                  <span>Tạm tính:</span>
                  <span>{formatCurrency(selectedBooking.booking.subtotalAmount)}</span>
                </div>
                <div className="booking-modal-price-row">
                  <span>Giảm giá:</span>
                  <span>-{formatCurrency(selectedBooking.booking.discountAmount)}</span>
                </div>
                <div className="booking-modal-price-row total">
                  <span>Tổng thanh toán:</span>
                  <strong>{formatCurrency(selectedBooking.booking.totalAmount)}</strong>
                </div>
              </div>
            </div>

            <div className="profile-modal-footer">
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="btn btn-primary"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Booking Confirmation Modal */}
      {cancelTarget && (
        <div className="profile-modal-overlay" onClick={() => !isCancelling && setCancelTarget(null)}>
          <div className="profile-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="profile-modal-header">
              <h3 className="profile-modal-title cancel-modal-title">Xác nhận hủy đặt chỗ</h3>
              <button
                type="button"
                onClick={() => !isCancelling && setCancelTarget(null)}
                className="profile-modal-close-btn dark-close"
                aria-label="Đóng hộp thoại hủy vé"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmCancel}>
              <div className="profile-modal-body">
                <p className="cancel-modal-note">
                  Hủy đặt chỗ <code>{cancelTarget.id}</code> sẽ kích hoạt quy trình Saga bồi hoàn
                  (trả ghế về AVAILABLE, hoàn voucher và tự động hoàn tiền nếu vé đã thanh toán).
                </p>

                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="cancel-booking-reason">
                    Lý do hủy đặt chỗ
                  </label>
                  <input
                    id="cancel-booking-reason"
                    type="text"
                    className="profile-input"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Nhập lý do hủy vé"
                    required
                  />
                </div>
              </div>

              <div className="profile-modal-footer">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  disabled={isCancelling}
                  className="btn btn-outline"
                >
                  Giữ lại vé
                </button>
                <button
                  type="submit"
                  disabled={isCancelling}
                  className="btn btn-danger-solid"
                >
                  {isCancelling ? 'Đang gửi yêu cầu...' : 'Xác nhận hủy đặt chỗ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
