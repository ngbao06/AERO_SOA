import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { bookingApi } from '../../api/bookingApi';
import { paymentApi } from '../../api/paymentApi';
import { flightApi } from '../../api/flightApi';
import { useToastStore } from '../../stores/useToastStore';
import './PurchasedTransactionsSection.css';

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
};

const getIsoDatePart = (iso) => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

export default function PurchasedTransactionsSection() {
  const showToast = useToastStore((state) => state.showToast);

  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | COMPLETED | PROCESSING | FAILED | REFUNDED | CANCELLED
  const [timeFilter, setTimeFilter] = useState('ALL'); // ALL | 7d | 30d | 90d | custom
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [selectedTxn, setSelectedTxn] = useState(null);

  const loadTransactions = useCallback(async ({ notifyOnError = false } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const bookingsRes = await bookingApi.getBookings({ page: 1, pageSize: 50 });
      const bookings = Array.isArray(bookingsRes) ? bookingsRes : bookingsRes?.items || [];

      if (bookings.length === 0) {
        setTransactions([]);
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

      const rows = [];
      bookings.forEach((bkg, idx) => {
        const paySummary = foundPayments[idx];
        const payDetail = detailResults[idx]?.status === 'fulfilled' ? detailResults[idx].value : null;
        const payment = payDetail || paySummary;
        if (!payment) return;

        const flight = flightMap[bkg.flightId] || null;
        const depCode = flight?.departureAirport?.iataCode || '';
        const arrCode = flight?.arrivalAirport?.iataCode || '';
        const routeText = depCode && arrCode ? `${depCode} → ${arrCode}` : '';
        const flightLabel = flight?.flightNumber
          ? `${flight.flightNumber}${routeText ? ` (${routeText})` : ''}`
          : `Booking ${bkg.id.slice(0, 8)}`;

        const pnrs = (bkg.tickets || []).map((t) => t.pnrCode).filter(Boolean);
        const rawTimestamp = payment.expiresAt || bkg.paymentDeadline || bkg.expiresAt || null;

        rows.push({
          id: payment.paymentId,
          bookingId: bkg.id,
          pnr: pnrs.join(', ') || null,
          serviceName: `Vé máy bay ${flightLabel}`,
          flightNumber: flight?.flightNumber || '',
          amount: Number(payment.amount ?? bkg.totalAmount ?? 0),
          paymentMethod: payDetail?.method || 'Gateway Payment',
          providerTransactionId: payDetail?.providerTransactionId || null,
          status: payment.status || 'PROCESSING',
          bookingStatus: bkg.status,
          rawTimestamp,
          formattedTime: formatDateTime(rawTimestamp),
        });
      });

      setTransactions(rows);
    } catch (err) {
      const msg = err?.message || 'Không thể tải danh sách giao dịch thanh toán.';
      setTransactions([]);
      setError(msg);
      if (notifyOnError) {
        showToast(msg, 'error', 3500);
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const filteredTransactions = useMemo(() => {
    const now = Date.now();
    return transactions.filter((txn) => {
      if (statusFilter !== 'ALL' && txn.status !== statusFilter) {
        return false;
      }

      if (searchTerm.trim()) {
        const query = searchTerm.trim().toLowerCase();
        const matchId = txn.id.toLowerCase().includes(query);
        const matchBooking = txn.bookingId.toLowerCase().includes(query);
        const matchPnr = txn.pnr?.toLowerCase().includes(query);
        const matchService = txn.serviceName.toLowerCase().includes(query);
        const matchRef = txn.providerTransactionId?.toLowerCase().includes(query);
        if (!matchId && !matchBooking && !matchPnr && !matchService && !matchRef) {
          return false;
        }
      }

      if (timeFilter !== 'ALL' && txn.rawTimestamp) {
        const ts = new Date(txn.rawTimestamp).getTime();
        if (!Number.isNaN(ts)) {
          if (timeFilter === '7d' && now - ts > 7 * 86400000) return false;
          if (timeFilter === '30d' && now - ts > 30 * 86400000) return false;
          if (timeFilter === '90d' && now - ts > 90 * 86400000) return false;
          if (timeFilter === 'custom' && customStartDate && customEndDate) {
            const datePart = getIsoDatePart(txn.rawTimestamp);
            if (datePart < customStartDate || datePart > customEndDate) return false;
          }
        }
      }

      return true;
    });
  }, [transactions, searchTerm, statusFilter, timeFilter, customStartDate, customEndDate]);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'COMPLETED':
        return (
          <span className="status-badge success">
            <CheckCircle2 size={13} />
            Thành công
          </span>
        );
      case 'FAILED':
      case 'CANCELLED':
        return (
          <span className="status-badge failed">
            <XCircle size={13} />
            {status === 'CANCELLED' ? 'Đã hủy' : 'Thất bại'}
          </span>
        );
      case 'REFUNDED':
        return (
          <span className="status-badge refunded">
            <RotateCcw size={13} />
            Đã hoàn tiền
          </span>
        );
      default:
        return (
          <span className="status-badge pending">
            <Clock size={13} />
            Đang xử lý
          </span>
        );
    }
  };

  return (
    <div className="txn-page-stack">
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">Danh sách giao dịch</h1>
            <p className="profile-section-subtitle">
              Tổng hợp lịch sử giao dịch thanh toán gắn với từng đơn đặt chỗ từ Payment Service.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline txn-refresh-btn"
            onClick={() => loadTransactions({ notifyOnError: true })}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="txn-filters-stack">
          <div className="txn-toolbar-top">
            <div className="txn-search-wrap">
              <Search size={16} className="txn-search-icon" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm mã GD, Booking ID, PNR, mã cổng TT..."
                className="txn-search-input"
              />
            </div>

            <div className="txn-status-pills">
              {[
                { id: 'ALL', label: `Tất cả (${transactions.length})`, cls: 'active-all' },
                { id: 'COMPLETED', label: 'Thành công', cls: 'active-success' },
                { id: 'PROCESSING', label: 'Đang xử lý', cls: 'active-all' },
                { id: 'FAILED', label: 'Thất bại', cls: 'active-failed' },
                { id: 'CANCELLED', label: 'Đã hủy', cls: 'active-failed' },
                { id: 'REFUNDED', label: 'Đã hoàn tiền', cls: 'active-refunded' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`txn-status-btn ${statusFilter === st.id ? st.cls : ''}`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="txn-time-bar">
            <span className="txn-time-label">
              <Calendar size={14} />
              Thời gian:
            </span>
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: '7d', label: '7 ngày qua' },
              { id: '30d', label: '30 ngày qua' },
              { id: '90d', label: '90 ngày qua' },
              { id: 'custom', label: 'Tùy chọn khoảng ngày' },
            ].map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTimeFilter(tf.id)}
                className={`txn-time-chip ${timeFilter === tf.id ? 'active' : ''}`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {timeFilter === 'custom' && (
            <div className="txn-custom-date-box animate-fade-in">
              <div className="txn-date-field">
                <label className="txn-date-label" htmlFor="txn-start-date">Từ ngày</label>
                <input
                  id="txn-start-date"
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="profile-input txn-date-input"
                />
              </div>
              <div className="txn-date-field">
                <label className="txn-date-label" htmlFor="txn-end-date">Đến ngày</label>
                <input
                  id="txn-end-date"
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="profile-input txn-date-input"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="txn-table-card">
        {loading && (
          <div className="txn-empty-state" aria-busy="true">
            <p>Đang tải dữ liệu giao dịch thanh toán...</p>
          </div>
        )}

        {!loading && error && (
          <div className="txn-empty-state txn-error-state" role="alert">
            <AlertCircle size={24} />
            <p>{error}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => loadTransactions({ notifyOnError: true })}
            >
              <RefreshCw size={15} />
              <span>Thử lại</span>
            </button>
          </div>
        )}

        {!loading && !error && filteredTransactions.length === 0 && (
          <div className="txn-empty-state">
            <div className="txn-empty-icon">
              <Receipt size={24} />
            </div>
            <h3 className="txn-empty-title">Không tìm thấy giao dịch</h3>
            <p className="txn-empty-desc">
              {transactions.length === 0
                ? 'Chưa có phiên thanh toán nào được khởi tạo cho các đơn đặt chỗ của bạn.'
                : 'Không có giao dịch nào khớp với bộ lọc hoặc từ khóa đã chọn.'}
            </p>
          </div>
        )}

        {!loading && !error && filteredTransactions.length > 0 && (
          <div className="txn-table-wrap">
            <table className="txn-table">
              <thead>
                <tr>
                  <th>Mã giao dịch</th>
                  <th>Dịch vụ &amp; Chuyến bay</th>
                  <th>Hạn / Thời điểm</th>
                  <th>Số tiền</th>
                  <th>Phương thức</th>
                  <th>Trạng thái</th>
                  <th className="txn-align-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((txn) => (
                  <tr key={txn.id}>
                    <td>
                      <div className="txn-id-cell">{txn.id.slice(0, 12)}...</div>
                      {txn.pnr && <div className="txn-pnr-sub">PNR: {txn.pnr}</div>}
                    </td>
                    <td className="txn-service-cell">
                      <div>{txn.serviceName}</div>
                      <div className="txn-booking-sub">Booking: {txn.bookingId.slice(0, 8)}...</div>
                    </td>
                    <td className="txn-time-cell">{txn.formattedTime}</td>
                    <td className="txn-amount-cell">{txn.amount.toLocaleString('vi-VN')} ₫</td>
                    <td>
                      <div className="txn-method-val">{txn.paymentMethod}</div>
                      {txn.providerTransactionId && (
                        <div className="txn-provider-ref">{txn.providerTransactionId}</div>
                      )}
                    </td>
                    <td>{getStatusBadge(txn.status)}</td>
                    <td className="txn-align-right">
                      <button
                        type="button"
                        onClick={() => setSelectedTxn(txn)}
                        className="btn txn-receipt-btn"
                      >
                        <FileText size={14} />
                        <span>Biên lai</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedTxn && (
        <div className="profile-modal-overlay" onClick={() => setSelectedTxn(null)}>
          <div className="profile-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="profile-modal-header dark">
              <div>
                <span className="txn-modal-eyebrow">Biên lai giao dịch</span>
                <h3 className="profile-modal-title">{selectedTxn.id.slice(0, 18)}...</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="profile-modal-close-btn"
                aria-label="Đóng biên lai"
              >
                <X size={18} />
              </button>
            </div>

            <div className="profile-modal-body">
              <div className="txn-modal-row border-bottom">
                <span>Trạng thái thanh toán:</span>
                <div>{getStatusBadge(selectedTxn.status)}</div>
              </div>
              <div className="txn-modal-row">
                <span>Payment ID:</span>
                <code>{selectedTxn.id}</code>
              </div>
              <div className="txn-modal-row">
                <span>Booking ID:</span>
                <code>{selectedTxn.bookingId}</code>
              </div>
              <div className="txn-modal-row">
                <span>Dịch vụ:</span>
                <strong>{selectedTxn.serviceName}</strong>
              </div>
              {selectedTxn.pnr && (
                <div className="txn-modal-row">
                  <span>Mã đặt chỗ (PNR):</span>
                  <strong className="txn-pnr-highlight">{selectedTxn.pnr}</strong>
                </div>
              )}
              <div className="txn-modal-row">
                <span>Phương thức:</span>
                <strong>{selectedTxn.paymentMethod}</strong>
              </div>
              <div className="txn-modal-row">
                <span>Mã tham chiếu Gateway:</span>
                <code>{selectedTxn.providerTransactionId || 'Chưa có'}</code>
              </div>
              <div className="txn-modal-row">
                <span>Thời hạn phiên:</span>
                <span>{selectedTxn.formattedTime}</span>
              </div>
              <div className="txn-modal-row border-top">
                <strong>Tổng số tiền:</strong>
                <strong className="txn-modal-amount">{selectedTxn.amount.toLocaleString('vi-VN')} ₫</strong>
              </div>
            </div>

            <div className="profile-modal-footer">
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="btn btn-primary"
              >
                Đóng biên lai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
