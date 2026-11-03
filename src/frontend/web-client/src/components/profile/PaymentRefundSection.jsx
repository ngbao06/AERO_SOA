import React, { useState } from 'react';
import { RotateCcw, CheckCircle2, Clock, Plus, X, ShieldAlert, CreditCard } from 'lucide-react';
import { MOCK_REFUNDS, MOCK_BOOKINGS } from '../../data/accountMockData';
import { useToastStore } from '../../stores/useToastStore';
import './PaymentRefundSection.css';

export default function PaymentRefundSection() {
  const { showToast } = useToastStore();
  const [refunds, setRefunds] = useState(MOCK_REFUNDS);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedPnr, setSelectedPnr] = useState(MOCK_BOOKINGS[0]?.pnr || '');
  const [reason, setReason] = useState('Đổi lịch trình cá nhân');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleCreateRefund = (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    setTimeout(() => {
      const newRefund = {
        id: `RF-2026-${Math.floor(100 + Math.random() * 900)}`,
        pnr: selectedPnr,
        flightNumber: 'VN214',
        flightRoute: 'TP. Hồ Chí Minh (SGN) ➔ Hà Nội (HAN)',
        requestDate: 'Hôm nay',
        completedDate: null,
        originalFare: 3450000,
        refundFee: 200000,
        refundAmount: 3250000,
        destination: 'Thẻ tín dụng Visa (*4242)',
        status: 'PROCESSING',
        statusLabel: 'Đang xử lý',
        reason: reason,
        bankRef: 'Đang khởi tạo lệnh hoàn',
        timeline: [
          { step: 'Tiếp nhận yêu cầu', time: 'Vừa xong', done: true },
          { step: 'Xác minh điều kiện vé với hãng bay', time: 'Đang xử lý', done: false },
          { step: 'Lệnh hoàn tiền qua cổng thanh toán', time: 'Chờ hãng duyệt', done: false },
          { step: 'Tiền về tài khoản / thẻ ngân hàng', time: 'Dự kiến 24-48h', done: false },
        ],
      };

      setRefunds([newRefund, ...refunds]);
      setIsSubmitting(false);
      setIsModalOpen(false);
      showToast(`Tạo yêu cầu hoàn tiền ${newRefund.id} thành công! Đang chờ đối soát từ hãng bay.`, 'success', 4000);
    }, 600);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Header Card */}
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">
              Thanh toán & Hoàn tiền
            </h1>
            <p className="profile-section-subtitle">
              Theo dõi tiến độ hoàn tiền vé máy bay, xử lý tra soát và hoàn trả về tài khoản / thẻ thanh toán ban đầu.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="btn btn-primary"
            style={{ fontSize: '0.8rem', padding: '10px 18px' }}
          >
            <Plus size={16} />
            <span>Tạo yêu cầu hoàn tiền mới</span>
          </button>
        </div>

        {/* Policy note */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          <ShieldAlert size={16} style={{ color: '#D97706', flexShrink: 0, marginTop: '2px' }} />
          <span style={{ lineHeight: 1.5 }}>
            Theo quy định của các hãng hàng không, tiền hoàn sẽ được hoàn về đúng phương thức thanh toán ban đầu (Thẻ tín dụng / Thẻ ATM / Ví điện tử). Thời gian nhận tiền tùy thuộc vào chu kỳ xử lý của ngân hàng phát hành (từ 1 - 7 ngày làm việc).
          </span>
        </div>
      </div>

      {/* 2. List of Refund Requests */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {refunds.map((rf) => (
          <div key={rf.id} className="refund-card-item">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', paddingBottom: '12px', borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.92rem', color: 'var(--navy)' }}>{rf.id}</span>
                <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.75rem', color: 'var(--primary)', background: '#EBF7FF', padding: '2px 8px', borderRadius: '6px' }}>
                  PNR: {rf.pnr}
                </span>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>({rf.flightRoute})</span>
              </div>

              <div>
                {rf.status === 'COMPLETED' ? (
                  <span className="status-badge success">
                    <CheckCircle2 size={13} />
                    Đã hoàn tiền ({rf.completedDate})
                  </span>
                ) : (
                  <span className="status-badge pending">
                    <Clock size={13} />
                    Đang xử lý
                  </span>
                )}
              </div>
            </div>

            {/* Financial Details */}
            <div className="refund-financial-grid">
              <div>
                <span style={{ color: 'var(--text-light)', fontSize: '0.72rem', display: 'block' }}>Giá vé ban đầu:</span>
                <span style={{ fontWeight: 700, color: 'var(--navy)' }}>{rf.originalFare.toLocaleString('vi-VN')} đ</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-light)', fontSize: '0.72rem', display: 'block' }}>Phí hoàn vé hãng:</span>
                <span style={{ fontWeight: 700, color: 'var(--navy)' }}>{rf.refundFee.toLocaleString('vi-VN')} đ</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-light)', fontSize: '0.72rem', display: 'block' }}>Số tiền thực nhận hoàn:</span>
                <span style={{ fontWeight: 900, color: '#059669', fontSize: '0.95rem' }}>
                  {rf.refundAmount.toLocaleString('vi-VN')} đ
                </span>
              </div>
              <div>
                <span style={{ color: 'var(--text-light)', fontSize: '0.72rem', display: 'block' }}>Hoàn về:</span>
                <span style={{ fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <CreditCard size={14} style={{ color: 'var(--text-light)' }} />
                  {rf.destination}
                </span>
              </div>
            </div>

            {/* Step Timeline */}
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--navy)', display: 'block', marginBottom: '10px' }}>
                Tiến trình hoàn tiền:
              </span>
              <div className="refund-timeline-track">
                {rf.timeline.map((step, idx) => (
                  <div
                    key={idx}
                    className={`refund-timeline-step ${step.done ? 'done' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, marginBottom: '4px' }}>
                      {step.done ? (
                        <CheckCircle2 size={14} style={{ color: '#059669', flexShrink: 0 }} />
                      ) : (
                        <Clock size={14} style={{ color: 'var(--text-light)', flexShrink: 0 }} />
                      )}
                      <span>{step.step}</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{step.time}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 3. Create Refund Request Modal */}
      {isModalOpen && (
        <div className="profile-modal-overlay">
          <div className="profile-modal-box">
            <div className="profile-modal-header">
              <h3 className="profile-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <RotateCcw size={18} style={{ color: 'var(--primary)' }} />
                Tạo yêu cầu hoàn tiền vé
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="profile-modal-close-btn"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateRefund}>
              <div className="profile-modal-body">
                <div className="profile-form-group">
                  <label className="profile-label">
                    Chọn chuyến bay cần hoàn vé:
                  </label>
                  <select
                    value={selectedPnr}
                    onChange={(e) => setSelectedPnr(e.target.value)}
                    className="profile-select"
                  >
                    {MOCK_BOOKINGS.map((b) => (
                      <option key={b.pnr} value={b.pnr}>
                        {b.pnr} — {b.flightNumber} ({b.departure.airportCode} ➔ {b.arrival.airportCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="profile-form-group">
                  <label className="profile-label">
                    Lý do hoàn vé:
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="profile-select"
                  >
                    <option value="Đổi lịch trình cá nhân">Đổi lịch trình công tác / cá nhân</option>
                    <option value="Hãng bay hoãn hoặc hủy chuyến">Hãng bay hoãn/hủy chuyến</option>
                    <option value="Sự cố y tế / sức khỏe bất khả kháng">Lý do sức khỏe bất khả kháng</option>
                    <option value="Khác">Lý do khác</option>
                  </select>
                </div>

                <div style={{ padding: '12px 14px', background: '#FEF3C7', borderRadius: '10px', border: '1px solid #FDE68A', color: '#92400E', fontSize: '0.75rem', lineHeight: 1.45 }}>
                  Sau khi gửi yêu cầu, hệ thống sẽ tự động đối soát điều kiện vé với hãng bay và hoàn tiền về thẻ/ví thanh toán trong 24-48 giờ làm việc.
                </div>
              </div>

              <div className="profile-modal-footer">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn btn-outline"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn btn-primary"
                >
                  {isSubmitting ? 'Đang gửi...' : 'Gửi yêu cầu hoàn vé'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
