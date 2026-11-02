import React, { useState, useMemo } from 'react';
import { Receipt, Search, Calendar, CheckCircle2, XCircle, Clock, RotateCcw, AlertCircle, FileText, X } from 'lucide-react';
import { MOCK_TRANSACTIONS } from '../../data/accountMockData';
import './PurchasedTransactionsSection.css';

export default function PurchasedTransactionsSection() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | SUCCESS | FAILED | REFUNDED
  const [timeFilter, setTimeFilter] = useState('30d'); // 30d | 90d | 2026-10 | 2026-09 | custom
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [selectedTxn, setSelectedTxn] = useState(null);

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    return MOCK_TRANSACTIONS.filter((txn) => {
      // 1. Status Filter
      if (statusFilter !== 'ALL' && txn.status !== statusFilter) {
        return false;
      }
      // 2. Search Term (ID, PNR, Service name)
      if (searchTerm) {
        const query = searchTerm.toLowerCase();
        const matchId = txn.id.toLowerCase().includes(query);
        const matchPnr = txn.pnr?.toLowerCase().includes(query);
        const matchService = txn.serviceName.toLowerCase().includes(query);
        if (!matchId && !matchPnr && !matchService) return false;
      }
      // 3. Time Filter
      if (timeFilter === '2026-10' && !txn.createdAt.startsWith('2026-10')) return false;
      if (timeFilter === '2026-09' && !txn.createdAt.startsWith('2026-09')) return false;
      if (timeFilter === '30d') {
        if (!txn.createdAt.startsWith('2026-10')) return false;
      }
      if (timeFilter === '90d') {
        if (!txn.createdAt.startsWith('2026-10') && !txn.createdAt.startsWith('2026-09') && !txn.createdAt.startsWith('2026-08')) return false;
      }
      if (timeFilter === 'custom' && customStartDate && customEndDate) {
        const txnDate = txn.createdAt.split(' ')[0];
        if (txnDate < customStartDate || txnDate > customEndDate) return false;
      }
      return true;
    });
  }, [searchTerm, statusFilter, timeFilter, customStartDate, customEndDate]);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span className="status-badge success">
            <CheckCircle2 size={13} />
            Thành công
          </span>
        );
      case 'FAILED':
        return (
          <span className="status-badge failed">
            <XCircle size={13} />
            Thất bại / Lỗi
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Header Card */}
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">
              Danh sách giao dịch
            </h1>
            <p className="profile-section-subtitle">
              Toàn bộ các giao dịch thanh toán vé máy bay và dịch vụ bổ sung, bao gồm các giao dịch chưa thành công do lỗi hệ thống hoặc quá hạn thanh toán.
            </p>
          </div>
        </div>

        {/* 2. Filters Toolbar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Top row: Search and Status Chips */}
          <div className="txn-toolbar-top">
            {/* Search Input */}
            <div className="txn-search-wrap">
              <Search size={16} className="txn-search-icon" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm mã GD (TXN-...), mã đặt chỗ (PNR)..."
                className="txn-search-input"
              />
            </div>

            {/* Status Pills */}
            <div className="txn-status-pills">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`txn-status-btn ${statusFilter === 'ALL' ? 'active-all' : ''}`}
              >
                Tất cả ({MOCK_TRANSACTIONS.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('SUCCESS')}
                className={`txn-status-btn ${statusFilter === 'SUCCESS' ? 'active-success' : ''}`}
              >
                Thành công
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('FAILED')}
                className={`txn-status-btn ${statusFilter === 'FAILED' ? 'active-failed' : ''}`}
              >
                Thất bại / Lỗi
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('REFUNDED')}
                className={`txn-status-btn ${statusFilter === 'REFUNDED' ? 'active-refunded' : ''}`}
              >
                Đã hoàn tiền
              </button>
            </div>
          </div>

          {/* Bottom row: Time Preset Filters */}
          <div className="txn-time-bar">
            <span className="txn-time-label">
              <Calendar size={14} />
              Lọc thời gian:
            </span>
            <button
              type="button"
              onClick={() => setTimeFilter('30d')}
              className={`txn-time-chip ${timeFilter === '30d' ? 'active' : ''}`}
            >
              30 ngày vừa qua
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter('90d')}
              className={`txn-time-chip ${timeFilter === '90d' ? 'active' : ''}`}
            >
              90 ngày qua
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter('2026-10')}
              className={`txn-time-chip ${timeFilter === '2026-10' ? 'active' : ''}`}
            >
              Tháng 10/2026
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter('2026-09')}
              className={`txn-time-chip ${timeFilter === '2026-09' ? 'active' : ''}`}
            >
              Tháng 09/2026
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter('custom')}
              className={`txn-time-chip ${timeFilter === 'custom' ? 'active' : ''}`}
            >
              Tùy chọn khoảng ngày ▾
            </button>
          </div>

          {/* Custom Date Inputs (when timeFilter === 'custom') */}
          {timeFilter === 'custom' && (
            <div className="txn-custom-date-box animate-fade-in">
              <div style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '4px' }}>Từ ngày</span>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="profile-input"
                  style={{ height: '34px', fontSize: '0.78rem' }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '4px' }}>Đến ngày</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="profile-input"
                  style={{ height: '34px', fontSize: '0.78rem' }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Transactions Table Card */}
      <div className="txn-table-card">
        {filteredTransactions.length === 0 ? (
          <div className="txn-empty-state">
            <div className="txn-empty-icon">
              <Receipt size={24} />
            </div>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--navy)' }}>Không tìm thấy giao dịch</h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px', maxWidth: '360px', margin: '4px auto 0' }}>
              Không có giao dịch nào khớp với bộ lọc hoặc từ khóa tìm kiếm đã chọn. Vui lòng thử đổi bộ lọc.
            </p>
          </div>
        ) : (
          <div className="txn-table-wrap">
            <table className="txn-table">
              <thead>
                <tr>
                  <th>Mã giao dịch</th>
                  <th>Dịch vụ & Chuyến bay</th>
                  <th>Thời gian</th>
                  <th>Số tiền</th>
                  <th>Phương thức TT</th>
                  <th>Trạng thái</th>
                  <th style={{ textAlign: 'right' }}>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((txn) => (
                  <tr key={txn.id}>
                    <td>
                      <div className="txn-id-cell">{txn.id}</div>
                      {txn.pnr && (
                        <div className="txn-pnr-sub">
                          PNR: {txn.pnr}
                        </div>
                      )}
                    </td>
                    <td className="txn-service-cell">
                      <div>{txn.serviceName}</div>
                      {txn.errorMessage && (
                        <div className="txn-error-callout">
                          <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
                          <span>{txn.errorMessage}</span>
                        </div>
                      )}
                    </td>
                    <td style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {txn.createdAt}
                    </td>
                    <td className="txn-amount-cell">
                      {txn.amount.toLocaleString('vi-VN')} đ
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--navy)' }}>{txn.paymentMethod}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>{txn.paymentGateway}</div>
                    </td>
                    <td>
                      {getStatusBadge(txn.status)}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedTxn(txn)}
                        className="btn"
                        style={{ padding: '6px 12px', fontSize: '0.78rem', color: 'var(--primary)', fontWeight: 700, gap: '4px' }}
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

      {/* 4. Transaction Receipt Modal */}
      {selectedTxn && (
        <div className="profile-modal-overlay">
          <div className="profile-modal-box">
            <div className="profile-modal-header dark">
              <div>
                <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '1px', opacity: 0.8 }}>Biên lai giao dịch</span>
                <h3 className="profile-modal-title" style={{ marginTop: '2px' }}>{selectedTxn.id}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="profile-modal-close-btn"
              >
                <X size={18} />
              </button>
            </div>

            <div className="profile-modal-body">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid var(--border)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Trạng thái giao dịch:</span>
                <div>{getStatusBadge(selectedTxn.status)}</div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Dịch vụ:</span>
                <span style={{ fontWeight: 700, color: 'var(--navy)', textAlign: 'right' }}>{selectedTxn.serviceName}</span>
              </div>

              {selectedTxn.pnr && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Mã đặt chỗ (PNR):</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 800, color: 'var(--primary)' }}>{selectedTxn.pnr}</span>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Thời gian tạo GD:</span>
                <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{selectedTxn.createdAt}</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Cổng thanh toán:</span>
                <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{selectedTxn.paymentGateway}</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Mã tham chiếu Gateway:</span>
                <span style={{ fontFamily: 'monospace', color: 'var(--navy)', background: '#F1F5F9', padding: '2px 8px', borderRadius: '4px' }}>{selectedTxn.gatewayRef}</span>
              </div>

              {selectedTxn.errorMessage && (
                <div style={{ padding: '12px', borderRadius: '10px', background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}>
                  <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', marginBottom: '4px' }}>
                    <AlertCircle size={15} />
                    Lý do không thành công:
                  </div>
                  <p style={{ fontSize: '0.75rem', lineHeight: 1.45, color: '#B91C1C' }}>
                    {selectedTxn.errorMessage}
                  </p>
                </div>
              )}

              <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 800, color: 'var(--navy)', fontSize: '0.92rem' }}>Tổng số tiền:</span>
                <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--primary)' }}>
                  {selectedTxn.amount.toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>

            <div className="profile-modal-footer">
              <button
                type="button"
                onClick={() => setSelectedTxn(null)}
                className="btn btn-primary"
                style={{ fontSize: '0.8rem' }}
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
