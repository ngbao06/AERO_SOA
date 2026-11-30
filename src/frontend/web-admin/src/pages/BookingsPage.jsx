import React, { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  Eye,
  XCircle,
  GitCommit,
  RotateCcw,
  Clock,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';
import bookingApi from '../api/bookingApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDateTime, getBookingStatusMeta } from '../utils/formatters';
import './CommonPage.css';

export default function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Modals state
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isSagaModalOpen, setIsSagaModalOpen] = useState(false);
  const [sagaStatusData, setSagaStatusData] = useState(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [refundData, setRefundData] = useState({ paymentId: '', amount: '', reason: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { showToast } = useToastStore();

  const loadBookings = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await bookingApi.getBookings({
        page,
        pageSize: 10,
        status: statusFilter || undefined,
      });

      const items = res && Array.isArray(res.items) ? res.items : Array.isArray(res) ? res : [];
      setBookings(items);
      setTotalPages(res?.totalPages || 1);
      setTotalItems(res?.totalItems ?? items.length);
    } catch (err) {
      setBookings([]);
      setTotalPages(1);
      setTotalItems(0);
      showToast(err.message || 'Không thể tải danh sách đơn đặt chỗ từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter, showToast]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleOpenDetail = async (booking) => {
    setSelectedBooking(booking);
    setIsDetailModalOpen(true);
    try {
      const detail = await bookingApi.getBooking(booking.id);
      if (detail) {
        setSelectedBooking(detail);
      }
    } catch {
      // Sử dụng dữ liệu từ dòng bảng hiện tại nếu không tải thêm được
    }
  };

  const handleOpenSaga = async (booking) => {
    setSelectedBooking(booking);
    setIsSagaModalOpen(true);
    setSagaStatusData(null);
    try {
      const data = await bookingApi.getBookingStatus(booking.id);
      setSagaStatusData(data);
    } catch (err) {
      showToast(err.message || 'Không thể tải trạng thái chuỗi Saga.', 'error');
    }
  };

  const handleOpenCancel = (booking) => {
    setSelectedBooking(booking);
    setCancelReason('Admin can thiệp hủy giao dịch theo yêu cầu');
    setIsCancelModalOpen(true);
  };

  const handleCancelSubmit = async () => {
    setIsSubmitting(true);
    try {
      await bookingApi.cancelBooking(selectedBooking.id, cancelReason);
      showToast('Đã kích hoạt Saga bồi hoàn (Compensation): nhả ghế và phục hồi voucher!', 'success');
      setIsCancelModalOpen(false);
      loadBookings();
    } catch (err) {
      showToast(err.message || 'Không thể hủy đơn đặt chỗ.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenRefund = async (booking) => {
    setSelectedBooking(booking);
    setRefundData({
      paymentId: '',
      amount: booking.totalAmount,
      reason: 'Hoàn tiền vé do chuyến bay thay đổi lịch',
    });
    setIsRefundModalOpen(true);
    try {
      const payInfo = await bookingApi.getBookingPayment(booking.id);
      if (payInfo?.paymentId) {
        setRefundData((prev) => ({
          ...prev,
          paymentId: payInfo.paymentId,
          amount: payInfo.amount || booking.totalAmount,
        }));
      }
    } catch (err) {
      showToast(err.message || 'Không tìm thấy giao dịch thanh toán của đơn đặt chỗ này.', 'warning');
    }
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundData.paymentId) {
      showToast('Không có mã giao dịch thanh toán (paymentId) hợp lệ để hoàn tiền.', 'warning');
      return;
    }
    setIsSubmitting(true);
    try {
      await bookingApi.refundPayment(refundData.paymentId, refundData.reason, refundData.amount);
      showToast('Đã thực hiện hoàn tiền giao dịch thành công!', 'success');
      setIsRefundModalOpen(false);
      loadBookings();
    } catch (err) {
      showToast(err.message || 'Không thể xử lý hoàn tiền.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Mã Booking ID',
      render: (item) => (
        <div>
          <strong style={{ color: 'var(--navy)', fontSize: '14px' }}>{item.id}</strong>
          <div style={{ fontSize: '11.5px', color: 'var(--text-light)' }}>Saga: {item.sagaId || 'N/A'}</div>
        </div>
      ),
    },
    {
      header: 'Người đặt (User ID)',
      accessor: 'userId',
      render: (item) => <code style={{ fontSize: '12px' }}>{item.userId}</code>,
    },
    {
      header: 'Tổng tiền thanh toán',
      render: (item) => (
        <div>
          <strong style={{ color: 'var(--primary-dark)', fontSize: '14px' }}>{formatCurrency(item.totalAmount)}</strong>
          {Number(item.discountAmount) > 0 && (
            <div style={{ fontSize: '11.5px', color: 'var(--accent)' }}>
              Giảm: -{formatCurrency(item.discountAmount)}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Hạn thanh toán',
      render: (item) => (
        <div style={{ fontSize: '12.5px' }}>
          {formatDateTime(item.expiresAt)}
        </div>
      ),
    },
    {
      header: 'Trạng thái',
      render: (item) => {
        const meta = getBookingStatusMeta(item.status);
        return <Badge variant={meta.variant} withDot>{meta.label}</Badge>;
      },
    },
    {
      header: 'Thao tác',
      align: 'right',
      render: (item) => (
        <div className="table-actions">
          <button
            type="button"
            className="action-btn action-primary"
            onClick={() => handleOpenSaga(item)}
            title="Xem chuỗi điều phối Saga"
          >
            <GitCommit size={15} />
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() => handleOpenDetail(item)}
            title="Chi tiết đơn và danh sách hành khách"
          >
            <Eye size={15} />
          </button>
          {item.status === 'CONFIRMED' && (
            <button
              type="button"
              className="action-btn"
              onClick={() => handleOpenRefund(item)}
              title="Xử lý hoàn tiền vé (Refund)"
            >
              <RotateCcw size={15} color="var(--accent)" />
            </button>
          )}
          {item.status === 'PENDING_PAYMENT' && (
            <button
              type="button"
              className="action-btn action-danger"
              onClick={() => handleOpenCancel(item)}
              title="Hủy đơn đặt chỗ & Kích hoạt compensation"
            >
              <XCircle size={15} />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h2 className="page-main-title">Đơn Đặt Chỗ & Giao Dịch Saga (Bookings)</h2>
          <p className="page-description">Theo dõi trạng thái giao dịch phân tán, bồi hoàn Saga và xử lý hoàn tiền</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={loadBookings} disabled={isLoading}>
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      <div className="filter-card">
        <div className="filter-item">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Tất cả trạng thái đặt chỗ</option>
            <option value="PENDING_PAYMENT">Chờ thanh toán (PENDING_PAYMENT)</option>
            <option value="CONFIRMED">Đã xác nhận & Xuất vé (CONFIRMED)</option>
            <option value="CANCELLED">Đã hủy (CANCELLED)</option>
            <option value="EXPIRED">Đã hết hạn giữ ghế (EXPIRED)</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={bookings}
        isLoading={isLoading}
        page={page}
        pageSize={10}
        totalItems={totalItems}
        totalPages={totalPages}
        onPageChange={(p) => setPage(p)}
        emptyMessage="Không có đơn đặt chỗ nào."
      />

      {/* Modal Chi Tiết Đơn Booking */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title={`Chi tiết Đơn đặt vé ${selectedBooking?.id}`}
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setIsDetailModalOpen(false)}>
            Đóng
          </button>
        }
      >
        {selectedBooking && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px', fontSize: '13px' }}>
              <div><strong>Mã chuyến bay:</strong> {selectedBooking.flightId}</div>
              <div><strong>Mã người dùng:</strong> {selectedBooking.userId}</div>
              <div><strong>Tiền vé gốc:</strong> {formatCurrency(selectedBooking.subtotalAmount)}</div>
              <div><strong>Giảm giá voucher:</strong> {formatCurrency(selectedBooking.discountAmount)}</div>
              <div><strong>Thực thu:</strong> <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{formatCurrency(selectedBooking.totalAmount)}</span></div>
              <div><strong>Thời điểm tạo:</strong> {formatDateTime(selectedBooking.createdAt)}</div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
              <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px' }}>Danh sách vé / hành khách</h4>
              {selectedBooking.tickets && selectedBooking.tickets.length > 0 ? (
                <ul style={{ paddingLeft: '20px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {selectedBooking.tickets.map((t, idx) => (
                    <li key={t.id || idx}>
                      <strong>PNR: {t.pnrCode || '—'}</strong> · Ghế: <strong>{t.seatNumber || '—'}</strong> ({t.cabinClass}) · Trạng thái: <code>{t.status}</code>
                    </li>
                  ))}
                </ul>
              ) : selectedBooking.passengers && selectedBooking.passengers.length > 0 ? (
                <ul style={{ paddingLeft: '20px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {selectedBooking.passengers.map((p, idx) => (
                    <li key={idx}>
                      <strong>{p.fullName}</strong> — CMND/CCCD/Hộ chiếu: <code>{p.identityDocument || 'Đã mã hóa tại service boundary'}</code>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Chưa có danh sách vé/hành khách đi kèm.</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Trạng Thái Chuỗi Saga Phân Tán */}
      <Modal
        isOpen={isSagaModalOpen}
        onClose={() => setIsSagaModalOpen(false)}
        title="Trạng Thái Chuỗi Giao Dịch Phân Tán (Saga Orchestration)"
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setIsSagaModalOpen(false)}>
            Đóng
          </button>
        }
      >
        {(() => {
          const effectiveStatus = sagaStatusData?.bookingStatus || selectedBooking?.status || 'UNKNOWN';
          const effectiveSagaStatus = sagaStatusData?.sagaStatus || 'IN_PROGRESS';
          const effectiveStep = sagaStatusData?.currentStep || effectiveSagaStatus || 'PAYMENT_PROCESSING';
          const isConfirmed = effectiveStatus === 'CONFIRMED' || effectiveSagaStatus === 'CONFIRMED';
          const isCompensated =
            effectiveStatus === 'CANCELLED' ||
            effectiveStatus === 'EXPIRED' ||
            effectiveSagaStatus === 'COMPENSATED' ||
            effectiveSagaStatus === 'REFUNDED';
          const isRefundPending = effectiveSagaStatus === 'REFUND_PENDING';
          const isManualReview = effectiveSagaStatus === 'MANUAL_REVIEW';
          const hasVoucher = Boolean(selectedBooking?.voucherCode || Number(selectedBooking?.discountAmount) > 0);
          const expiresDisplay = formatDateTime(sagaStatusData?.expiresAt || selectedBooking?.expiresAt);

          const renderStepIcon = (state) => {
            if (state === 'done') return <CheckCircle size={18} color="var(--success)" />;
            if (state === 'compensated') return <RotateCcw size={18} color="var(--accent)" />;
            if (state === 'failed') return <XCircle size={18} color="var(--danger)" />;
            if (state === 'pending') return <Clock size={18} color="var(--warning)" />;
            return <AlertTriangle size={18} color="var(--text-light)" />;
          };

          const steps = [
            {
              key: 'LockSeat',
              state: isCompensated ? 'compensated' : 'done',
              title: 'Khóa ghế tạm thời (LockSeat / ReleaseSeatLock):',
              desc: isCompensated
                ? 'Đã giải phóng khóa ghế về AVAILABLE sau bồi hoàn Saga'
                : 'Đã giữ ghế trong Redis (TTL 300s) + kiểm soát lạc quan trên CSDL',
            },
            {
              key: 'ApplyVoucher',
              state: !hasVoucher ? 'skipped' : isCompensated ? 'compensated' : 'done',
              title: 'Áp dụng ưu đãi (ApplyVoucher / RestoreVoucher):',
              desc: !hasVoucher
                ? 'Không áp dụng mã giảm giá cho đơn đặt chỗ này'
                : isCompensated
                ? 'Đã hoàn trả trạng thái mã giảm giá tại Loyalty & Voucher Service'
                : `Đã khóa / sử dụng mã ưu đãi (${formatCurrency(selectedBooking?.discountAmount || 0)})`,
            },
            {
              key: 'ProcessPayment',
              state: isConfirmed
                ? 'done'
                : isManualReview
                ? 'failed'
                : isRefundPending
                ? 'pending'
                : effectiveSagaStatus === 'REFUNDED'
                ? 'compensated'
                : isCompensated
                ? 'failed'
                : 'pending',
              title: 'Thanh toán (ProcessPayment):',
              desc: isConfirmed
                ? 'Cổng MOMO / Stripe đã xác nhận thành công (Idempotency Key)'
                : effectiveSagaStatus === 'REFUNDED'
                ? 'Đã hoàn tiền qua cổng MOMO / Stripe (RefundPayment hoàn tất)'
                : isRefundPending
                ? 'Đang chờ xử lý yêu cầu hoàn tiền (REFUND_PENDING)'
                : isManualReview
                ? 'Bồi hoàn thất bại — Cần quản trị viên kiểm tra thủ công (MANUAL_REVIEW)'
                : isCompensated
                ? 'Giao dịch thanh toán không hoàn tất / đã hủy trước khi thu tiền'
                : 'Đang chờ khách hàng hoàn tất thanh toán MOMO / Stripe',
            },
            {
              key: 'IssueTicket',
              state: isConfirmed ? 'done' : isCompensated || isManualReview ? 'failed' : 'skipped',
              title: 'Xuất vé điện tử (IssueTicket):',
              desc: isConfirmed
                ? 'Đã cấp vé điện tử (PNR + QR ký số) và phát sự kiện Notification'
                : isCompensated || isManualReview
                ? 'Không phát hành vé do Saga đã chuyển sang bồi hoàn / hủy'
                : 'Chờ bước thanh toán hoàn tất để cấp phát mã vé',
            },
          ];

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ padding: '12px', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)', fontSize: '13px', display: 'grid', gap: '4px' }}>
                <div><strong>Saga ID:</strong> <code>{sagaStatusData?.sagaId || selectedBooking?.sagaId || 'N/A'}</code></div>
                <div><strong>Booking Status:</strong> <code>{effectiveStatus}</code></div>
                <div><strong>Saga Status:</strong> <span style={{ fontWeight: 700, color: isManualReview ? 'var(--danger)' : 'var(--primary)' }}>{effectiveSagaStatus}</span></div>
                <div><strong>Bước / Trạng thái hiện thời:</strong> <code>{effectiveStep}</code></div>
                <div><strong>Hạn giữ chỗ:</strong> <span>{expiresDisplay}</span></div>
              </div>

              {isManualReview && (
                <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-sm)', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontSize: '13px', fontWeight: 600 }}>
                  Cảnh báo: Giao dịch đang ở trạng thái MANUAL_REVIEW. Vui lòng kiểm tra đối soát cổng thanh toán trước khi đóng sự cố.
                </div>
              )}

              <div>
                <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '12px' }}>Tiến trình thực thi Saga (Forward &amp; Compensating):</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {steps.map((step) => (
                    <div key={step.key} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '13px' }}>
                      <div style={{ marginTop: '2px', flexShrink: 0 }}>{renderStepIcon(step.state)}</div>
                      <span>
                        <strong>{step.title}</strong> {step.desc}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Hủy Đơn Booking */}
      <ConfirmModal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        onConfirm={handleCancelSubmit}
        title="Xác nhận hủy đơn đặt chỗ"
        message={`Bạn có chắc chắn muốn hủy đơn booking "${selectedBooking?.id}"? Hệ thống sẽ kích hoạt Saga bồi hoàn để mở khóa ghế và hoàn lại voucher nếu còn hạn.`}
        confirmText="Xác nhận hủy & Bồi hoàn"
        isLoading={isSubmitting}
      />

      {/* Modal Hoàn Tiền (Refund) */}
      <Modal
        isOpen={isRefundModalOpen}
        onClose={() => setIsRefundModalOpen(false)}
        title={`Xử lý hoàn tiền đơn ${selectedBooking?.id}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsRefundModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleRefundSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang gửi hoàn tiền...' : 'Xác nhận hoàn tiền'}
            </button>
          </>
        }
      >
        <form onSubmit={handleRefundSubmit}>
          <div className="form-group">
            <label className="form-label">Số tiền hoàn (VND)</label>
            <input
              type="text"
              value={refundData.amount}
              onChange={(e) => setRefundData({ ...refundData, amount: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Lý do hoàn tiền</label>
            <textarea
              rows={3}
              value={refundData.reason}
              onChange={(e) => setRefundData({ ...refundData, reason: e.target.value })}
              required
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

