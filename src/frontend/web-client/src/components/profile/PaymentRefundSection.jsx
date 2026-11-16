import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { bookingApi } from '../../api/bookingApi';
import { paymentApi } from '../../api/paymentApi';
import { flightApi } from '../../api/flightApi';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import './PaymentRefundSection.css';

const formatCurrency = (val) => `${(Number(val) || 0).toLocaleString('vi-VN')} ₫`;

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
};

const buildSagaSteps = (bookingStatus, paymentStatus, sagaState) => {
  const isRefunded = paymentStatus === 'REFUNDED';
  const isCancelled = bookingStatus === 'CANCELLED';
  const isFailed = bookingStatus === 'PAYMENT_FAILED' || paymentStatus === 'FAILED';
  const isCompensated =
    sagaState?.sagaStatus === 'COMPENSATED' ||
    sagaState?.sagaStatus === 'REFUNDED' ||
    isRefunded;

  return [
    {
      step: 'Ghi nhận yêu cầu hủy / lỗi',
      detail: bookingStatus,
      done: isCancelled || isFailed || isRefunded,
    },
    {
      step: 'Điều phối bồi hoàn Saga',
      detail: sagaState?.currentStep || (isCompensated ? 'COMPENSATED' : 'IN_PROGRESS'),
      done: isCancelled || isFailed || isRefunded,
    },
    {
      step: 'Xử lý thanh toán / hoàn tiền',
      detail: paymentStatus || 'NO_PAYMENT',
      done: isRefunded || paymentStatus === 'CANCELLED' || paymentStatus === 'FAILED' || !paymentStatus,
    },
    {
      step: 'Hoàn tất đối soát',
      detail: isRefunded ? 'Đã hoàn tiền' : isCompensated ? 'Đã nhả ghế / voucher' : 'Đang xử lý',
      done: isRefunded || (isCancelled && paymentStatus !== 'COMPLETED') || isFailed,
    },
  ];
};

export default function PaymentRefundSection() {
  const showToast = useToastStore((state) => state.showToast);
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'ADMIN';

  const [records, setRecords] = useState([]);
  const [eligibleBookings, setEligibleBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [reason, setReason] = useState('Hành khách thay đổi kế hoạch bay');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [refundingPaymentId, setRefundingPaymentId] = useState(null);

  const loadRefundData = useCallback(async ({ notifyOnError = false } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const bookingsRes = await bookingApi.getBookings({ page: 1, pageSize: 50 });
      const bookings = Array.isArray(bookingsRes) ? bookingsRes : bookingsRes?.items || [];

      if (bookings.length === 0) {
        setRecords([]);
        setEligibleBookings([]);
        return;
      }

      const uniqueFlightIds = Array.from(new Set(bookings.map((b) => b.flightId).filter(Boolean)));
      const [paymentResults, flightResults] = await Promise.all([
        Promise.allSettled(bookings.map((b) => paymentApi.getBookingPayment(b.id))),
        Promise.allSettled(uniqueFlightIds.map((fid) => flightApi.getFlightById(fid))),
      ]);

      const flightMap = {};
      uniqueFlightIds.forEach((fid, idx) => {
        if (flightResults[idx]?.status === 'fulfilled' && flightResults[idx].value) {
          flightMap[fid] = flightResults[idx].value;
        }
      });

      const foundPayments = paymentResults.map((res) =>
        res.status === 'fulfilled' ? res.value : null
      );

      const detailResults = await Promise.allSettled(
        foundPayments.map((pay) =>
          pay?.paymentId ? paymentApi.getPaymentStatus(pay.paymentId) : Promise.resolve(null)
        )
      );

      const refundCandidates = [];
      const cancellable = [];

      bookings.forEach((bkg, idx) => {
        const paySummary = foundPayments[idx];
        const payDetail = detailResults[idx]?.status === 'fulfilled' ? detailResults[idx].value : null;
        const payment = payDetail || paySummary;
        const flight = flightMap[bkg.flightId] || null;
        const pnrs = (bkg.tickets || []).map((t) => t.pnrCode).filter(Boolean).join(', ');

        const depCode = flight?.departureAirport?.iataCode || '—';
        const arrCode = flight?.arrivalAirport?.iataCode || '—';
        const routeLabel = flight
          ? `${flight.flightNumber} (${depCode} → ${arrCode})`
          : `Booking ${bkg.id.slice(0, 8)}`;

        if (bkg.status === 'CONFIRMED' || bkg.status === 'PENDING_PAYMENT') {
          cancellable.push({
            id: bkg.id,
            pnr: pnrs || bkg.id.slice(0, 8),
            routeLabel,
            status: bkg.status,
            amount: Number(bkg.totalAmount || 0),
          });
        }

        const isRefundOrCompRecord =
          payment?.status === 'REFUNDED' ||
          payment?.status === 'CANCELLED' ||
          payment?.status === 'FAILED' ||
          bkg.status === 'CANCELLED' ||
          bkg.status === 'PAYMENT_FAILED';

        if (isRefundOrCompRecord) {
          refundCandidates.push({
            bookingId: bkg.id,
            paymentId: payment?.paymentId || null,
            pnr: pnrs || bkg.id.slice(0, 8),
            routeLabel,
            bookingStatus: bkg.status,
            paymentStatus: payment?.status || null,
            method: payDetail?.method || null,
            providerTransactionId: payDetail?.providerTransactionId || null,
            amount: Number(payment?.amount ?? bkg.totalAmount ?? 0),
            updatedTime: payment?.expiresAt || bkg.expiresAt || null,
          });
        }
      });

      const statusResults = await Promise.allSettled(
        refundCandidates.map((rec) => bookingApi.getBookingStatus(rec.bookingId))
      );

      const enrichedRecords = refundCandidates.map((rec, idx) => {
        const sagaState = statusResults[idx]?.status === 'fulfilled' ? statusResults[idx].value : null;
        return {
          ...rec,
          sagaState,
          timeline: buildSagaSteps(rec.bookingStatus, rec.paymentStatus, sagaState),
        };
      });

      setRecords(enrichedRecords);
      setEligibleBookings(cancellable);
      setSelectedBookingId((prev) =>
        cancellable.some((c) => c.id === prev) ? prev : cancellable[0]?.id || ''
      );
    } catch (err) {
      const msg = err?.message || 'Không thể tải dữ liệu hoàn tiền và hủy vé.';
      setRecords([]);
      setEligibleBookings([]);
      setError(msg);
      if (notifyOnError) {
        showToast(msg, 'error', 3500);
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadRefundData();
  }, [loadRefundData]);

  const selectedBookingObj = useMemo(
    () => eligibleBookings.find((b) => b.id === selectedBookingId) || null,
    [eligibleBookings, selectedBookingId]
  );

  const handleRequestCancelRefund = async (e) => {
    e.preventDefault();
    if (!selectedBookingId) {
      showToast('Không có đặt chỗ hợp lệ để hủy / hoàn tiền.', 'error', 3000);
      return;
    }

    setIsSubmitting(true);
    try {
      await bookingApi.cancelBooking(selectedBookingId, reason.trim() || 'Passenger requested cancellation');
      setIsModalOpen(false);
      showToast(
        'Đã gửi yêu cầu hủy đặt chỗ & bồi hoàn Saga. Trạng thái hoàn tiền sẽ được cập nhật tự động.',
        'success',
        4500
      );
      await loadRefundData();
    } catch (err) {
      showToast(err?.message || 'Không thể tạo yêu cầu hủy / hoàn tiền.', 'error', 4000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDirectPaymentRefund = async (rec) => {
    if (!rec.paymentId) return;
    setRefundingPaymentId(rec.paymentId);
    try {
      await paymentApi.refundPayment(rec.paymentId, {
        reason: 'Manual refund from profile portal',
        amount: rec.amount.toFixed(2),
      });
      showToast(`Đã gửi lệnh hoàn tiền cho giao dịch ${rec.paymentId}.`, 'success', 3500);
      await loadRefundData();
    } catch (err) {
      showToast(err?.message || 'Không thể hoàn tiền trực tiếp cho giao dịch này.', 'error', 3500);
    } finally {
      setRefundingPaymentId(null);
    }
  };

  return (
    <div className="refund-page-stack">
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">Thanh toán &amp; Hoàn tiền</h1>
            <p className="profile-section-subtitle">
              Theo dõi các đơn hủy, giao dịch bồi hoàn Saga và gửi yêu cầu hủy vé / hoàn tiền trước giờ khởi hành.
            </p>
          </div>

          <div className="refund-header-actions">
            <button
              type="button"
              className="btn btn-outline refund-btn-sm"
              onClick={() => loadRefundData({ notifyOnError: true })}
              disabled={loading}
            >
              <RefreshCw size={15} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              disabled={eligibleBookings.length === 0}
              className="btn btn-primary refund-btn-sm"
            >
              <Plus size={16} />
              <span>Yêu cầu hủy &amp; hoàn tiền</span>
            </button>
          </div>
        </div>

        <div className="refund-policy-banner">
          <ShieldAlert size={16} className="refund-policy-icon" />
          <span>
            Khi hủy đặt chỗ đã thanh toán (<code>CONFIRMED</code>) trước giờ bay, Booking Saga Orchestrator sẽ
            tự động thu hồi vé, trả ghế về <code>AVAILABLE</code>, hoàn voucher (nếu có) và gửi lệnh hoàn tiền về
            Payment Service.
          </span>
        </div>
      </div>

      {loading && (
        <div className="refund-state-box" aria-busy="true">
          <p>Đang tải danh sách yêu cầu hoàn tiền và bồi hoàn...</p>
        </div>
      )}

      {!loading && error && (
        <div className="refund-state-box error" role="alert">
          <AlertCircle size={24} />
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => loadRefundData({ notifyOnError: true })}
          >
            <RefreshCw size={15} />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {!loading && !error && records.length === 0 && (
        <div className="refund-state-box">
          <RotateCcw size={26} />
          <h3>Chưa có giao dịch hoàn tiền hoặc hủy vé</h3>
          <p>
            {eligibleBookings.length > 0
              ? `Bạn hiện có ${eligibleBookings.length} đặt chỗ đang hoạt động. Nhấn "Yêu cầu hủy & hoàn tiền" nếu muốn hủy vé.`
              : 'Bạn chưa có đặt chỗ nào ở trạng thái hủy, lỗi thanh toán hoặc hoàn tiền.'}
          </p>
        </div>
      )}

      {!loading && !error && records.length > 0 && (
        <div className="refund-page-stack">
          {records.map((rec) => {
            const isRefunded = rec.paymentStatus === 'REFUNDED';
            return (
              <div key={rec.bookingId} className="refund-card-item">
                <div className="refund-card-header">
                  <div className="refund-card-ids">
                    <span className="refund-id-mono">{rec.bookingId.slice(0, 12)}...</span>
                    <span className="refund-pnr-pill">PNR: {rec.pnr}</span>
                    <span className="refund-route-text">{rec.routeLabel}</span>
                  </div>

                  <div className="refund-card-badges">
                    {isRefunded ? (
                      <span className="status-badge success">
                        <CheckCircle2 size={13} />
                        Đã hoàn tiền (REFUNDED)
                      </span>
                    ) : (
                      <span className="status-badge pending">
                        <Clock size={13} />
                        {rec.bookingStatus}
                        {rec.paymentStatus ? ` · TT: ${rec.paymentStatus}` : ''}
                      </span>
                    )}

                    {isAdmin && rec.bookingStatus === 'CANCELLED' && rec.paymentStatus === 'COMPLETED' && rec.paymentId && (
                      <button
                        type="button"
                        className="btn btn-outline refund-btn-sm"
                        disabled={refundingPaymentId === rec.paymentId}
                        onClick={() => handleDirectPaymentRefund(rec)}
                      >
                        {refundingPaymentId === rec.paymentId ? 'Đang hoàn...' : 'Hoàn tiền trực tiếp'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="refund-financial-grid">
                  <div>
                    <span className="refund-meta-label">Giá trị đặt chỗ / thanh toán:</span>
                    <span className="refund-meta-val">{formatCurrency(rec.amount)}</span>
                  </div>
                  <div>
                    <span className="refund-meta-label">Mã Payment:</span>
                    <span className="refund-meta-mono">{rec.paymentId || 'Chưa tạo'}</span>
                  </div>
                  <div>
                    <span className="refund-meta-label">Phương thức:</span>
                    <span className="refund-method-wrap">
                      <CreditCard size={14} />
                      {rec.method || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="refund-meta-label">Cập nhật gần nhất:</span>
                    <span className="refund-meta-val">{formatDateTime(rec.updatedTime)}</span>
                  </div>
                </div>

                <div className="refund-timeline-section">
                  <span className="refund-timeline-heading">Tiến trình Saga &amp; Hoàn tiền:</span>
                  <div className="refund-timeline-track">
                    {rec.timeline.map((step, idx) => (
                      <div key={idx} className={`refund-timeline-step ${step.done ? 'done' : ''}`}>
                        <div className="refund-step-title">
                          {step.done ? (
                            <CheckCircle2 size={14} className="refund-step-icon done" />
                          ) : (
                            <Clock size={14} className="refund-step-icon" />
                          )}
                          <span>{step.step}</span>
                        </div>
                        <div className="refund-step-detail">{step.detail}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <div className="profile-modal-overlay" onClick={() => !isSubmitting && setIsModalOpen(false)}>
          <div className="profile-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="profile-modal-header">
              <h3 className="profile-modal-title refund-modal-title">
                <RotateCcw size={18} className="refund-modal-icon" />
                <span>Yêu cầu hủy đặt chỗ &amp; hoàn tiền</span>
              </h3>
              <button
                type="button"
                onClick={() => !isSubmitting && setIsModalOpen(false)}
                className="profile-modal-close-btn"
                aria-label="Đóng hộp thoại"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRequestCancelRefund}>
              <div className="profile-modal-body">
                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="refund-booking-select">
                    Chọn đặt chỗ cần hủy / hoàn tiền:
                  </label>
                  <select
                    id="refund-booking-select"
                    value={selectedBookingId}
                    onChange={(e) => setSelectedBookingId(e.target.value)}
                    className="profile-select"
                    required
                  >
                    {eligibleBookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        PNR {b.pnr} — {b.routeLabel} ({b.status} · {formatCurrency(b.amount)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="refund-reason-select">
                    Lý do hủy vé:
                  </label>
                  <select
                    id="refund-reason-select"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="profile-select"
                  >
                    <option value="Hành khách thay đổi kế hoạch bay">Hành khách thay đổi kế hoạch bay</option>
                    <option value="Đặt nhầm thông tin chuyến bay">Đặt nhầm thông tin chuyến bay</option>
                    <option value="Lý do sức khỏe / bất khả kháng">Lý do sức khỏe / bất khả kháng</option>
                    <option value="Khác">Lý do khác</option>
                  </select>
                </div>

                {selectedBookingObj && (
                  <div className="refund-modal-warning">
                    {selectedBookingObj.status === 'CONFIRMED'
                      ? `Đơn ${selectedBookingObj.pnr} đã xác nhận thanh toán (${formatCurrency(selectedBookingObj.amount)}). Hệ thống sẽ hủy vé và kích hoạt hoàn tiền tự động.`
                      : `Đơn ${selectedBookingObj.pnr} đang chờ thanh toán. Hệ thống sẽ hủy đơn và nhả khóa ghế ngay lập tức.`}
                  </div>
                )}
              </div>

              <div className="profile-modal-footer">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmitting}
                  className="btn btn-outline"
                >
                  Đóng
                </button>
                <button type="submit" disabled={isSubmitting} className="btn btn-primary">
                  {isSubmitting ? 'Đang xử lý...' : 'Xác nhận gửi yêu cầu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
