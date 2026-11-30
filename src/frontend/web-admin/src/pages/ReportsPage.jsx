import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, BarChart3, TrendingUp, Calendar, Filter, AlertCircle } from 'lucide-react';
import reportApi from '../api/reportApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import './CommonPage.css';

const formatDateInput = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getDefaultRange = () => {
  const today = new Date();
  const from = new Date(today.getTime() - 30 * 86400000);
  return {
    from: formatDateInput(from),
    to: formatDateInput(today),
  };
};

export default function ReportsPage() {
  const defaultRange = getDefaultRange();
  const groupBy = 'day';
  const [snapshotType, setSnapshotType] = useState('DAILY');
  const [fromDate, setFromDate] = useState(defaultRange.from);
  const [toDate, setToDate] = useState(defaultRange.to);

  const [revenueItems, setRevenueItems] = useState([]);
  const [loadFactorData, setLoadFactorData] = useState({ soldSeats: 0, totalSeats: 0, loadFactor: 0 });
  const [snapshots, setSnapshots] = useState([]);
  const [revPage, setRevPage] = useState(1);
  const [snapPage, setSnapPage] = useState(1);
  const pageSize = 10;

  const [revenueError, setRevenueError] = useState('');
  const [loadFactorError, setLoadFactorError] = useState('');
  const [snapshotsError, setSnapshotsError] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [isRebuilding, setIsRebuilding] = useState(false);
  const [activeTab, setActiveTab] = useState('revenue');

  const { showToast } = useToastStore();

  const loadReports = useCallback(async () => {
    if (!fromDate || !toDate) {
      showToast('Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc.', 'warning');
      return;
    }

    const startDate = new Date(`${fromDate}T00:00:00.000Z`);
    const endDate = new Date(`${toDate}T23:59:59.999Z`);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      showToast('Khoảng thời gian không hợp lệ.', 'warning');
      return;
    }
    if (startDate > endDate) {
      showToast('Ngày bắt đầu (From) phải nhỏ hơn hoặc bằng ngày kết thúc (To).', 'warning');
      return;
    }
    const diffDays = (endDate.getTime() - startDate.getTime()) / 86400000;
    if (diffDays > 91) {
      showToast('Khoảng thời gian truy vấn tối đa là 90 ngày theo quy định Analytics Service.', 'warning');
      return;
    }

    const from = startDate.toISOString();
    const to = endDate.toISOString();

    setIsLoading(true);
    setRevenueError('');
    setLoadFactorError('');
    setSnapshotsError('');

    try {
      const [revRes, lfRes, snapRes] = await Promise.allSettled([
        reportApi.getRevenue({ from, to, groupBy }),
        reportApi.getLoadFactor({ from, to }),
        reportApi.getSnapshots({ snapshotType, from, to }),
      ]);

      if (revRes.status === 'fulfilled') {
        setRevenueItems(Array.isArray(revRes.value?.items) ? revRes.value.items : []);
        setRevPage(1);
      } else {
        setRevenueItems([]);
        setRevenueError(revRes.reason?.message || 'Không thể tải báo cáo doanh thu cho bộ lọc này.');
      }

      if (lfRes.status === 'fulfilled') {
        setLoadFactorData(
          lfRes.value || {
            soldSeats: 0,
            totalSeats: 0,
            loadFactor: 0,
          }
        );
      } else {
        setLoadFactorData({ soldSeats: 0, totalSeats: 0, loadFactor: 0 });
        setLoadFactorError(lfRes.reason?.message || 'Không thể tải dữ liệu hệ số tải trọng ghế.');
      }

      if (snapRes.status === 'fulfilled') {
        setSnapshots(Array.isArray(snapRes.value?.items) ? snapRes.value.items : []);
        setSnapPage(1);
      } else {
        setSnapshots([]);
        setSnapshotsError(snapRes.reason?.message || 'Không thể tải danh sách MongoDB Snapshots.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [fromDate, toDate, groupBy, snapshotType, showToast]);

  const handleRebuildSnapshots = async () => {
    const startDate = new Date(`${fromDate}T00:00:00.000Z`);
    const endDate = new Date(`${toDate}T23:59:59.999Z`);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || startDate > endDate) {
      showToast('Khoảng thời gian đồng bộ Snapshot không hợp lệ.', 'warning');
      return;
    }

    setIsRebuilding(true);
    try {
      await reportApi.rebuildSnapshots({
        snapshotType,
        from: startDate.toISOString(),
        to: endDate.toISOString(),
      });
      showToast(`Đã đồng bộ Read Model Snapshots (${snapshotType}) thành công!`, 'success');
      await loadReports();
    } catch (err) {
      showToast(err.message || 'Không thể đồng bộ Read Model Snapshots.', 'error');
    } finally {
      setIsRebuilding(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const revenueColumns = [
    {
      header: 'Ngày',
      render: (item) => <strong style={{ color: 'var(--navy)' }}>{item.key}</strong>,
    },
    {
      header: 'Số đơn đặt chỗ hoàn tất',
      accessor: 'bookingCount',
      align: 'right',
    },
    {
      header: 'Doanh thu thuần',
      align: 'right',
      render: (item) => (
        <strong style={{ color: 'var(--primary-dark)', fontSize: '14.5px' }}>
          {formatCurrency(item.revenue)}
        </strong>
      ),
    },
  ];

  const snapshotColumns = [
    {
      header: 'Loại Snapshot',
      render: (item) => <Badge variant="info">{item.snapshotType}</Badge>,
    },
    {
      header: 'Khoảng thời gian',
      render: (item) => `${formatDateTime(item.periodStart)} — ${formatDateTime(item.periodEnd)}`,
    },
    {
      header: 'Thời điểm sinh Snapshot',
      render: (item) => formatDateTime(item.generatedAt),
    },
  ];

  const renderPanelError = (message) =>
    message ? (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '12px 16px',
          borderRadius: '10px',
          backgroundColor: '#FEF2F2',
          border: '1px solid #FECACA',
          color: '#991B1B',
          fontSize: '13.5px',
          fontWeight: 500,
        }}
      >
        <AlertCircle size={18} style={{ flexShrink: 0 }} />
        <span>{message}</span>
      </div>
    ) : null;

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h2 className="page-main-title">Báo Cáo Phân Tích &amp; CQRS Read Model (Reports)</h2>
          <p className="page-description">Truy vấn Read Model phân tích doanh thu, tỷ lệ ghế và lịch sử snapshot tổng hợp</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={loadReports} disabled={isLoading || isRebuilding}>
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleRebuildSnapshots} disabled={isRebuilding || isLoading}>
            <TrendingUp size={16} />
            <span>{isRebuilding ? 'Đang đồng bộ...' : 'Đồng bộ Snapshots'}</span>
          </button>
        </div>
      </div>

      {/* Bộ lọc khoảng thời gian chung cho cả 3 báo cáo */}
      <div className="filter-card" style={{ flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '13px' }}>
          <Calendar size={16} color="var(--primary)" />
          <span>Khoảng thời gian:</span>
        </div>
        <div className="filter-item" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label htmlFor="report-from-date" style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
            Từ ngày
          </label>
          <input
            id="report-from-date"
            type="date"
            value={fromDate}
            max={toDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div className="filter-item" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label htmlFor="report-to-date" style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
            Đến ngày
          </label>
          <input
            id="report-to-date"
            type="date"
            value={toDate}
            min={fromDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
        <button type="button" className="btn btn-primary" onClick={loadReports} disabled={isLoading}>
          <Filter size={15} />
          <span>Áp dụng bộ lọc</span>
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
        <button
          type="button"
          className={`btn ${activeTab === 'revenue' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('revenue')}
        >
          <BarChart3 size={16} />
          <span>Phân tích doanh thu</span>
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'loadFactor' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('loadFactor')}
        >
          <TrendingUp size={16} />
          <span>Hệ số tải trọng ghế</span>
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'snapshots' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('snapshots')}
        >
          <Calendar size={16} />
          <span>MongoDB Snapshots</span>
        </button>
      </div>

      {activeTab === 'revenue' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="filter-card" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Filter size={16} color="var(--primary)" />
              <span style={{ fontWeight: 600, fontSize: '13px' }}>Nhóm doanh thu:</span>
              <Badge variant="info">Theo Ngày (Daily CQRS Read Model)</Badge>
            </div>
            <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
              Analytics Service Read Model hiện tổng hợp doanh thu chuẩn theo ngày (`groupBy=day`).
            </span>
          </div>

          {renderPanelError(revenueError)}

          {(() => {
            const totalItems = revenueItems.length;
            const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
            const pagedRevenue = revenueItems.slice((revPage - 1) * pageSize, revPage * pageSize);
            return (
              <DataTable
                columns={revenueColumns}
                data={pagedRevenue}
                isLoading={isLoading}
                page={revPage}
                pageSize={pageSize}
                totalItems={totalItems}
                totalPages={totalPages}
                onPageChange={setRevPage}
                emptyMessage={revenueError ? 'Không có dữ liệu do báo cáo doanh thu báo lỗi ở trên.' : 'Chưa có dữ liệu doanh thu trong khoảng thời gian đã chọn.'}
              />
            );
          })()}
        </div>
      )}

      {activeTab === 'loadFactor' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {renderPanelError(loadFactorError)}
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <div className="stat-card">
              <div className="stat-content">
                <span className="stat-label">Ghế đã bán</span>
                <span className="stat-value">{loadFactorData?.soldSeats || 0}</span>
                <span className="stat-subtext">Đã phát hành vé thành công</span>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-content">
                <span className="stat-label">Tổng tải trọng ghế</span>
                <span className="stat-value">{loadFactorData?.totalSeats || 0}</span>
                <span className="stat-subtext">Sức chứa toàn đội bay</span>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-content">
                <span className="stat-label">Tỷ lệ lấp đầy (Load Factor)</span>
                <span className="stat-value" style={{ color: 'var(--primary)' }}>
                  {((loadFactorData?.loadFactor || 0) * 100).toFixed(1)}%
                </span>
                <span className="stat-subtext">Tỷ lệ lấp đầy trung bình</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'snapshots' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="filter-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '13px' }}>
              <Filter size={16} color="var(--primary)" />
              <span>Chu kỳ Snapshot:</span>
            </div>
            <select
              value={snapshotType}
              onChange={(e) => setSnapshotType(e.target.value)}
              style={{ width: '200px' }}
            >
              <option value="DAILY">Hàng ngày (DAILY)</option>
              <option value="WEEKLY">Hàng tuần (WEEKLY)</option>
              <option value="MONTHLY">Hàng tháng (MONTHLY)</option>
            </select>
          </div>

          {renderPanelError(snapshotsError)}

          {(() => {
            const totalItems = snapshots.length;
            const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
            const pagedSnapshots = snapshots.slice((snapPage - 1) * pageSize, snapPage * pageSize);
            return (
              <DataTable
                columns={snapshotColumns}
                data={pagedSnapshots}
                isLoading={isLoading}
                page={snapPage}
                pageSize={pageSize}
                totalItems={totalItems}
                totalPages={totalPages}
                onPageChange={setSnapPage}
                emptyMessage="Chưa có snapshot nào được tạo trong khoảng thời gian đã chọn."
              />
            );
          })()}
        </div>
      )}
    </div>
  );
}
