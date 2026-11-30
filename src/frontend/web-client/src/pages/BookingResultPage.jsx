import React, { useEffect, useState, useCallback } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle,
  XCircle,
  Clock,
  Plane,
  User,
  QrCode,
  Printer,
  Home,
  Copy,
  Check,
  ArrowRight,
  RefreshCw,
  RotateCcw,
  AlertTriangle,
  Search,
} from 'lucide-react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import { bookingApi } from '../api/bookingApi';
import { flightApi } from '../api/flightApi';
import { paymentApi } from '../api/paymentApi';
import { useBookingStore } from '../stores/useBookingStore';
import { useSearchStore } from '../stores/useSearchStore';
import { useAuthStore } from '../stores/useAuthStore';
import { useToastStore } from '../stores/useToastStore';
import { useCurrentRoute, navigate } from '../utils/navigation';
import {
  formatVND,
  formatTimeOnly,
  formatFlightDate,
  computeFlightDuration,
  getPassengerDisplayName,
  PAYMENT_METHOD_LABELS,
} from '../components/booking/bookingFormatters';
import './BookingResultPage.css';

const normalizeQueryStatus = (raw) => {
  if (!raw) return null;
  const upper = String(raw).toUpperCase();
  if (upper === 'SUCCESS' || upper === 'CONFIRMED') return 'SUCCESS';
  if (upper === 'FAILED' || upper === 'PAYMENT_FAILED' || upper === 'CANCELLED') return 'FAILED';
  if (upper === 'EXPIRED') return 'EXPIRED';
  return null;
};

export default function BookingResultPage() {
  const { query } = useCurrentRoute();
  const {
    bookingId: storeBookingId,
    bookingResult,
    resultStatus,
    resultError,
    passengers,
    passengerSeats,
    contactInfo,
    paymentMethod,
    paymentId: storePaymentId,
    setBookingSession,
    setPaymentSession,
    setSeatLock,
    setResultState,
    clearAllPassengerSeats,
    resetBooking,
  } = useBookingStore();
  const { selectedFlight, fromAirport, toAirport, departureDate } = useSearchStore();
  const user = useAuthStore((state) => state.user);
  const showToast = useToastStore((state) => state.showToast);

  const targetBookingId =
    query.bookingId ||
    storeBookingId ||
    bookingResult?.id ||
    bookingResult?.bookingId ||
    null;

  const [loading, setLoading] = useState(Boolean(targetBookingId));
  const [fetchError, setFetchError] = useState(null);
  const [booking, setBooking] = useState(null);
  const [paymentInfo, setPaymentInfo] = useState(null);
  const [flightInfo, setFlightInfo] = useState(selectedFlight || null);
  const [ticketDetailsMap, setTicketDetailsMap] = useState({});
  const [copiedPnr, setCopiedPnr] = useState(false);
  const [qrImageUrl, setQrImageUrl] = useState('');

  const tickets = booking?.tickets || bookingResult?.tickets || [];
  const firstIssuedTicket = tickets.find((t) => {
    const detailed = t?.id ? ticketDetailsMap[t.id] : null;
    return detailed?.qrCode || t?.qrCode;
  });
  const sampleQrPayload = firstIssuedTicket
    ? ticketDetailsMap[firstIssuedTicket.id]?.qrCode || firstIssuedTicket.qrCode
    : null;

  const isStripeSuccessReturn =
    String(query.provider || '').toLowerCase() === 'stripe' &&
    normalizeQueryStatus(query.status) === 'SUCCESS';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!isStripeSuccessReturn || typeof window === 'undefined') return undefined;

    showToast('Thanh toán Stripe đã thành công! Bạn có thể đóng trang này.', 'success', 7000);

    const payload = {
      type: 'STRIPE_PAYMENT_SUCCESS',
      sessionId: query.session_id || null,
      bookingId: targetBookingId || null,
      timestamp: Date.now(),
    };

    try {
      window.localStorage.setItem('aero_stripe_payment_success', JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }

    let channel = null;
    try {
      if (typeof window.BroadcastChannel === 'function') {
        channel = new window.BroadcastChannel('aero_stripe_payment');
        channel.postMessage(payload);
      }
    } catch {
      // Ignore BroadcastChannel errors
    }

    try {
      if (window.opener && !window.opener.closed) {
        window.opener.location.reload();
      }
    } catch {
      // Ignore cross-origin opener restrictions
    }

    return () => {
      if (channel) channel.close();
    };
  }, [isStripeSuccessReturn, query.session_id, targetBookingId, showToast]);

  useEffect(() => {
    let active = true;
    if (!sampleQrPayload) {
      setQrImageUrl('');
      return () => {
        active = false;
      };
    }

    QRCode.toDataURL(sampleQrPayload, { width: 160, margin: 1 })
      .then((url) => {
        if (active) setQrImageUrl(url);
      })
      .catch(() => {
        if (active) setQrImageUrl('');
      });

    return () => {
      active = false;
    };
  }, [sampleQrPayload]);

  const loadBookingResult = useCallback(async () => {
    if (!targetBookingId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setFetchError(null);
    try {
      const bookingRes = await bookingApi.getBookingById(targetBookingId);
      setBooking(bookingRes);

      const [paymentSettled, flightSettled] = await Promise.allSettled([
        paymentApi.getBookingPayment(targetBookingId),
        bookingRes?.flightId && (!selectedFlight || selectedFlight.id !== bookingRes.flightId)
          ? flightApi.getFlightById(bookingRes.flightId)
          : Promise.resolve(selectedFlight),
      ]);

      if (paymentSettled.status === 'fulfilled' && paymentSettled.value) {
        setPaymentInfo(paymentSettled.value);
      }
      if (flightSettled.status === 'fulfilled' && flightSettled.value) {
        setFlightInfo(flightSettled.value);
      }

      // Fetch individual ticket QR payload when booking is CONFIRMED
      if (bookingRes?.status === 'CONFIRMED' && Array.isArray(bookingRes.tickets)) {
        const missingQrTickets = bookingRes.tickets.filter((t) => t?.id && !t.qrCode);
        if (missingQrTickets.length > 0) {
          const qrResults = await Promise.allSettled(
            missingQrTickets.map((t) => bookingApi.getTicketById(t.id))
          );
          const nextMap = {};
          qrResults.forEach((r) => {
            if (r.status === 'fulfilled' && r.value?.id) {
              nextMap[r.value.id] = r.value;
            }
          });
          setTicketDetailsMap(nextMap);
        }
      }
    } catch (err) {
      const msg = err?.message || 'Không thể tải thông tin kết quả đặt vé từ máy chủ.';
      setFetchError(msg);
      showToast(msg, 'error', 4000);
    } finally {
      setLoading(false);
    }
  }, [targetBookingId, selectedFlight, showToast]);

  useEffect(() => {
    loadBookingResult();
  }, [loadBookingResult]);

  // Resolve final status from real booking first, then URL query / store
  const displayStatus = (() => {
    if (booking?.status === 'CONFIRMED') return 'SUCCESS';
    if (booking?.status === 'PAYMENT_FAILED' || booking?.status === 'CANCELLED') return 'FAILED';
    if (booking?.status === 'EXPIRED') return 'EXPIRED';

    const fromQuery = normalizeQueryStatus(query.status);
    if (fromQuery) return fromQuery;
    if (resultStatus) return resultStatus;
    if (booking?.status === 'PENDING_PAYMENT') return 'PENDING';
    return null;
  })();

  const handleCopyPnr = (pnrText) => {
    if (!pnrText) return;
    navigator.clipboard?.writeText(pnrText);
    setCopiedPnr(true);
    showToast('Đã sao chép mã đặt chỗ (PNR).', 'success', 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleGoHome = () => {
    resetBooking();
    navigate('/');
  };

  const handleReselectSeats = () => {
    clearAllPassengerSeats();
    setBookingSession(null);
    setPaymentSession(null);
    setSeatLock(null);
    setResultState(null, null);

    if (flightInfo?.id || selectedFlight?.id) {
      navigate('/booking/seats');
    } else {
      navigate('/flights/search/1');
    }
  };

  const handleRetryPayment = () => {
    if (booking?.status === 'PENDING_PAYMENT') {
      navigate('/booking/payment');
      return;
    }
    handleReselectSeats();
  };

  const renderFlightSummaryCard = () => {
    if (!flightInfo) return null;

    const airlineName =
      flightInfo.airline?.name || flightInfo.airlineName || flightInfo.airline?.code || '';
    const depIata =
      flightInfo.departure?.iataCode ||
      flightInfo.departureAirport?.iataCode ||
      fromAirport?.iataCode ||
      '';
    const depCity =
      flightInfo.departure?.city ||
      flightInfo.departureAirport?.city ||
      fromAirport?.city ||
      '';
    const depTime = formatTimeOnly(flightInfo.departure?.time || flightInfo.departureTime);

    const arrIata =
      flightInfo.arrival?.iataCode ||
      flightInfo.arrivalAirport?.iataCode ||
      toAirport?.iataCode ||
      '';
    const arrCity =
      flightInfo.arrival?.city ||
      flightInfo.arrivalAirport?.city ||
      toAirport?.city ||
      '';
    const arrTime = formatTimeOnly(flightInfo.arrival?.time || flightInfo.arrivalTime);

    const flightDateStr =
      departureDate ||
      (flightInfo.departureTime && String(flightInfo.departureTime).includes('T')
        ? String(flightInfo.departureTime).split('T')[0]
        : '') ||
      (flightInfo.departure?.time && String(flightInfo.departure.time).includes('T')
        ? String(flightInfo.departure.time).split('T')[0]
        : '');

    const duration = computeFlightDuration(flightInfo);

    return (
      <div className="e-ticket-card">
        <div className="e-ticket-header">
          <div className="airline-brand-info">
            <span className="airline-dot" />
            <strong>
              {airlineName ? `${airlineName} • ` : ''}
              {flightInfo.flightNumber || '---'}
            </strong>
          </div>
          <span
            className={`ticket-status-badge ${
              displayStatus === 'FAILED'
                ? 'badge-failed'
                : displayStatus === 'EXPIRED'
                  ? 'badge-expired'
                  : ''
            }`}
          >
            {displayStatus === 'SUCCESS'
              ? 'ĐÃ XUẤT VÉ (ISSUED)'
              : displayStatus === 'FAILED'
                ? 'ĐÃ BỒI HOÀN SAGA'
                : displayStatus === 'EXPIRED'
                  ? 'ĐÃ HẾT HẠN GIỮ CHỖ'
                  : 'CHỜ THANH TOÁN'}
          </span>
        </div>

        <div className="e-ticket-flight-body">
          <div className="flight-route-visual">
            <div className="airport-col">
              <span className="airport-time">{depTime}</span>
              <span className="airport-iata">{depIata}</span>
              {depCity && <span className="airport-city">{depCity}</span>}
            </div>

            <div className="flight-arrow-col">
              <span className="flight-duration">{duration}</span>
              <div className="route-arrow-line">
                <Plane size={16} className="route-flight-icon" />
              </div>
              <span className="flight-type-note">Bay thẳng</span>
            </div>

            <div className="airport-col">
              <span className="airport-time">{arrTime}</span>
              <span className="airport-iata">{arrIata}</span>
              {arrCity && <span className="airport-city">{arrCity}</span>}
            </div>
          </div>

          {flightDateStr && (
            <div className="flight-date-tag">
              Ngày bay: <strong>{formatFlightDate(flightDateStr)}</strong>
              {flightInfo.plane?.registrationCode
                ? ` • Tàu bay ${flightInfo.plane.registrationCode}`
                : ''}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="booking-result-page-wrapper">
        <BookingStepperHeader currentStep={4} />
        <div className="booking-result-main-container">
          <div className="result-state-card">
            <RefreshCw size={32} className="result-spin-icon" />
            <h2>Đang tải thông tin đặt vé...</h2>
            <p>Hệ thống đang đồng bộ dữ liệu vé điện tử và thanh toán từ máy chủ.</p>
          </div>
        </div>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="booking-result-page-wrapper">
        <BookingStepperHeader currentStep={4} />
        <div className="booking-result-main-container">
          <div className="result-state-card result-error-state" role="alert">
            <div className="hero-icon-ring error-ring">
              <AlertTriangle size={40} className="hero-error-icon" />
            </div>
            <h2>Không thể tải chi tiết đặt vé</h2>
            <p>{fetchError}</p>
            <div className="result-actions-strip">
              <button type="button" className="btn btn-primary" onClick={loadBookingResult}>
                <RefreshCw size={17} />
                <span>Thử lại</span>
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleGoHome}>
                <Home size={17} />
                <span>Về trang chủ</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!targetBookingId && !displayStatus && !bookingResult) {
    return (
      <div className="booking-result-page-wrapper">
        <BookingStepperHeader currentStep={4} />
        <div className="booking-result-main-container">
          <div className="result-state-card">
            <div className="hero-icon-ring empty-ring">
              <Search size={36} className="hero-empty-icon" />
            </div>
            <h2>Chưa có thông tin đặt vé</h2>
            <p>
              Không tìm thấy mã đặt chỗ hoặc giao dịch gần đây. Bạn có thể tìm chuyến bay mới hoặc kiểm tra lịch sử đặt chỗ trong tài khoản.
            </p>
            <div className="result-actions-strip">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('/flights/search/1')}
              >
                <Plane size={17} />
                <span>Tìm chuyến bay</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/mybooking')}
              >
                <span>Quản lý đặt chỗ</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pnrList = Array.from(new Set(tickets.map((t) => t?.pnrCode).filter(Boolean)));
  const primaryPnr = pnrList.join(' • ') || '';
  const recipientEmail = contactInfo?.email || user?.email || '';
  const resolvedPaymentId = paymentInfo?.paymentId || storePaymentId || null;
  const resolvedAmount =
    booking?.totalAmount ?? paymentInfo?.amount ?? bookingResult?.totalAmount ?? 0;
  const resolvedDiscount = Number(booking?.discountAmount ?? bookingResult?.discountAmount ?? 0);
  const effectiveMethodCode =
    paymentInfo?.method ||
    (query.provider ? String(query.provider).toUpperCase() : null) ||
    paymentMethod;
  const resolvedMethod = PAYMENT_METHOD_LABELS[effectiveMethodCode] || effectiveMethodCode;

  return (
    <div className="booking-result-page-wrapper">
      <BookingStepperHeader currentStep={4} />

      <div className="booking-result-main-container">
        {/* STATE 1: SUCCESS / CONFIRMED */}
        {displayStatus === 'SUCCESS' && (
          <>
            <div className="result-success-hero-card">
              <div className="hero-icon-ring">
                <CheckCircle size={48} className="hero-check-icon" />
              </div>
              <h1>{isStripeSuccessReturn ? 'Thanh toán Stripe thành công!' : 'Đặt vé máy bay thành công!'}</h1>
              <p className="hero-subtext">
                {isStripeSuccessReturn ? (
                  <>
                    Giao dịch thanh toán qua Stripe đã thành công. <strong>Bạn có thể thoát/đóng trang này.</strong>{' '}
                    Trang thanh toán trước đó đã được tự động tải lại để cập nhật trạng thái giao dịch và vé điện tử.
                  </>
                ) : (
                  <>
                    Giao dịch thanh toán đã được xác thực. Vé điện tử (E-ticket) đã được phát hành
                    {recipientEmail ? (
                      <>
                        {' '}
                        và gửi tới email <strong>{recipientEmail}</strong>
                      </>
                    ) : (
                      ''
                    )}
                    .
                  </>
                )}
              </p>

              {isStripeSuccessReturn && (
                <div style={{ marginTop: '14px' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => window.close()}
                  >
                    <span>Đóng trang này</span>
                  </button>
                </div>
              )}

              {primaryPnr && (
                <div className="pnr-highlight-box">
                  <span className="pnr-tag-label">MÃ ĐẶT CHỖ (PNR)</span>
                  <div className="pnr-code-row">
                    <span className="pnr-code-value">{primaryPnr}</span>
                    <button
                      type="button"
                      className="btn-copy-pnr"
                      onClick={() => handleCopyPnr(primaryPnr)}
                      title="Sao chép mã PNR"
                    >
                      {copiedPnr ? <Check size={16} className="text-success" /> : <Copy size={16} />}
                      <span>{copiedPnr ? 'Đã chép' : 'Sao chép'}</span>
                    </button>
                  </div>
                  <span className="pnr-hint">
                    Dùng mã này cùng giấy tờ tùy thân để làm thủ tục tại quầy check-in
                  </span>
                </div>
              )}
            </div>

            {renderFlightSummaryCard()}

            <div className="e-ticket-card">
              <div className="e-ticket-passengers-list">
                <div className="section-label">Danh sách hành khách & Vé điện tử:</div>
                <div className="passengers-cards-grid">
                  {(tickets.length > 0 ? tickets : passengers).map((item, index) => {
                    const isTicketItem = Boolean(item?.seatNumber || item?.pnrCode || item?.ticketId);
                    const matchedPax = passengers[index];
                    const paxName = isTicketItem
                      ? item.passengerName || getPassengerDisplayName(matchedPax, index)
                      : getPassengerDisplayName(item, index);
                    const seatCode = isTicketItem
                      ? item.seatNumber
                      : passengerSeats[item?.id]?.seatCode;
                    const pnrCode = isTicketItem ? item.pnrCode : null;

                    return (
                      <div key={item?.id || index} className="pax-ticket-box">
                        <div className="pax-name-row">
                          <User size={15} className="pax-avatar-icon" />
                          <strong>{paxName}</strong>
                        </div>
                        <div className="pax-seat-row">
                          <span>Ghế:</span>
                          <span className="seat-code-highlight">{seatCode || '--'}</span>
                          {pnrCode && <span className="seat-note">PNR: {pnrCode}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="e-ticket-payment-details">
                {booking?.id && (
                  <div className="payment-meta-row">
                    <span className="meta-label">Mã đặt chỗ hệ thống (Booking ID):</span>
                    <span className="meta-val code">{booking.id}</span>
                  </div>
                )}
                <div className="payment-meta-row">
                  <span className="meta-label">Phương thức thanh toán:</span>
                  <span className="meta-val">
                    <strong>{resolvedMethod}</strong>
                  </span>
                </div>
                {resolvedPaymentId && (
                  <div className="payment-meta-row">
                    <span className="meta-label">Mã giao dịch thanh toán:</span>
                    <span className="meta-val code">{resolvedPaymentId}</span>
                  </div>
                )}
                {resolvedDiscount > 0 && (
                  <div className="payment-meta-row">
                    <span className="meta-label">Giảm giá voucher:</span>
                    <span className="meta-val text-success">-{formatVND(resolvedDiscount)}</span>
                  </div>
                )}
                <div className="payment-meta-row">
                  <span className="meta-label">Tổng tiền đã thanh toán:</span>
                  <span className="meta-val total-amount">{formatVND(resolvedAmount)}</span>
                </div>
                <div className="payment-meta-row">
                  <span className="meta-label">Trạng thái:</span>
                  <span className="meta-val text-success">
                    <strong>Thành công • Đã xác nhận (CONFIRMED)</strong>
                  </span>
                </div>
              </div>

              <div className="e-ticket-qr-footer">
                <div className="qr-preview-box">
                  {qrImageUrl ? (
                    <img
                      src={qrImageUrl}
                      alt={`Mã QR vé điện tử ${primaryPnr || 'AERO_SOA'}`}
                      className="qr-preview-image"
                    />
                  ) : (
                    <QrCode size={64} className="qr-symbol" />
                  )}
                  <span>{sampleQrPayload ? 'Mã QR đã ký điện tử' : 'Quét mã tại quầy Check-in'}</span>
                </div>
                <div className="e-ticket-footer-text">
                  {sampleQrPayload && (
                    <p className="qr-signed-token-line" title={sampleQrPayload}>
                      Chữ ký QR điện tử: <code>{sampleQrPayload.slice(0, 36)}…</code>
                    </p>
                  )}
                  <p>
                    Quý khách vui lòng có mặt tại sân bay trước giờ khởi hành ít nhất{' '}
                    <strong>90 phút</strong> đối với chuyến bay nội địa.
                  </p>
                  <p>Hành lý xách tay tiêu chuẩn: 1 kiện 07kg/khách.</p>
                </div>
              </div>
            </div>

            <div className="result-actions-strip">
              <button type="button" className="btn btn-primary" onClick={handleGoHome}>
                <Home size={18} />
                <span>Về trang chủ</span>
              </button>

              <button type="button" className="btn btn-secondary" onClick={handlePrint}>
                <Printer size={18} />
                <span>In vé / Tải PDF</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/mybooking')}
              >
                <span>Quản lý đặt chỗ</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </>
        )}

        {/* STATE 2: FAILED / PAYMENT_FAILED / CANCELLED */}
        {displayStatus === 'FAILED' && (
          <>
            <div className="result-success-hero-card result-failed-hero">
              <div className="hero-icon-ring error-ring">
                <XCircle size={48} className="hero-error-icon" />
              </div>
              <h1>Thanh toán không thành công</h1>
              <p className="hero-subtext">
                {resultError ||
                  'Giao dịch thanh toán thất bại hoặc đã bị hủy. Đơn đặt chỗ chưa thể xác nhận xuất vé.'}
              </p>

              <div className="saga-compensation-box">
                <div className="saga-comp-header">
                  <RotateCcw size={18} />
                  <strong>Cơ chế bồi hoàn tự động (Saga Compensation)</strong>
                </div>
                <ul>
                  <li>
                    <strong>ReleaseSeatLock:</strong> Các ghế bạn đã chọn đã được mở khóa và trả về trạng thái khả dụng.
                  </li>
                  <li>
                    <strong>RestoreVoucher:</strong> Nếu bạn có áp dụng mã giảm giá/voucher, hệ thống đã hoàn lại trạng thái khả dụng cho voucher.
                  </li>
                  <li>
                    Nếu phát sinh khấu trừ trễ từ cổng thanh toán, hệ thống tự động kích hoạt hoàn tiền về tài khoản nguồn.
                  </li>
                </ul>
              </div>

              {targetBookingId && (
                <div className="result-meta-pill-row">
                  <span>Booking ID: <code>{targetBookingId}</code></span>
                  {booking?.sagaId && <span>Saga ID: <code>{booking.sagaId}</code></span>}
                </div>
              )}
            </div>

            {renderFlightSummaryCard()}

            <div className="result-actions-strip">
              <button type="button" className="btn btn-primary" onClick={handleRetryPayment}>
                <RefreshCw size={18} />
                <span>
                  {booking?.status === 'PENDING_PAYMENT'
                    ? 'Thử thanh toán lại'
                    : 'Chọn lại ghế & Đặt lại'}
                </span>
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/flights/search/1')}
              >
                <span>Tìm chuyến bay khác</span>
              </button>

              <button type="button" className="btn btn-secondary" onClick={handleGoHome}>
                <Home size={18} />
                <span>Về trang chủ</span>
              </button>
            </div>
          </>
        )}

        {/* STATE 3: EXPIRED */}
        {displayStatus === 'EXPIRED' && (
          <>
            <div className="result-success-hero-card result-expired-hero">
              <div className="hero-icon-ring expired-ring">
                <Clock size={48} className="hero-expired-icon" />
              </div>
              <h1>Đã hết thời gian giữ ghế 5 phút</h1>
              <p className="hero-subtext">
                {resultError ||
                  'Phiên giữ chỗ và thanh toán trong 5 phút đã kết thúc trước khi giao dịch hoàn tất.'}
              </p>

              <div className="saga-compensation-box expired-comp-box">
                <div className="saga-comp-header">
                  <Clock size={18} />
                  <strong>Thông tin giải phóng giữ chỗ tự động</strong>
                </div>
                <ul>
                  <li>
                    Khóa ghế tạm thời (TTL 5 phút) đã tự động hết hiệu lực để nhường chỗ cho các hành khách khác.
                  </li>
                  <li>
                    Mã giảm giá/voucher gắn với phiên giữ chỗ (nếu có) đã được tự động khôi phục.
                  </li>
                </ul>
              </div>

              {targetBookingId && (
                <div className="result-meta-pill-row">
                  <span>Booking ID: <code>{targetBookingId}</code></span>
                </div>
              )}
            </div>

            {renderFlightSummaryCard()}

            <div className="result-actions-strip">
              <button type="button" className="btn btn-primary" onClick={handleReselectSeats}>
                <RotateCcw size={18} />
                <span>Chọn lại ghế</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/flights/search/1')}
              >
                <span>Tìm chuyến bay khác</span>
              </button>

              <button type="button" className="btn btn-secondary" onClick={handleGoHome}>
                <Home size={18} />
                <span>Về trang chủ</span>
              </button>
            </div>
          </>
        )}

        {/* PENDING_PAYMENT fallback if user navigates directly to /booking/result?bookingId=... before payment */}
        {displayStatus === 'PENDING' && (
          <>
            <div className="result-success-hero-card result-expired-hero">
              <div className="hero-icon-ring expired-ring">
                <Clock size={48} className="hero-expired-icon" />
              </div>
              <h1>Đơn đặt chỗ đang chờ thanh toán</h1>
              <p className="hero-subtext">
                Booking <code>{targetBookingId}</code> hiện đang ở trạng thái <strong>PENDING_PAYMENT</strong>. Bạn có thể tiếp tục thanh toán hoặc làm mới trạng thái.
              </p>
            </div>

            {renderFlightSummaryCard()}

            <div className="result-actions-strip">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('/booking/payment')}
              >
                <span>Tiếp tục thanh toán</span>
                <ArrowRight size={16} />
              </button>

              <button type="button" className="btn btn-secondary" onClick={loadBookingResult}>
                <RefreshCw size={17} />
                <span>Kiểm tra lại trạng thái</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
