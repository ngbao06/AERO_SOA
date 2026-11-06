import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, BarChart3, TrendingUp, Calendar, Filter } from 'lucide-react';
import reportApi from '../api/reportApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import './CommonPage.css';

export default function ReportsPage() {
  const [groupBy, setGroupBy] = useState('airline');
  const [revenueItems, setRevenueItems] = useState([]);
  const [loadFactorData, setLoadFactorData] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('revenue');

  const { showToast } = useToastStore();

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    try {
      const now = new Date();
      const from = new Date(now.getTime() - 30 * 86400000).toISOString();
      const to = now.toISOString();

      const [revRes, lfRes, snapRes] = await Promise.all([
        reportApi.getRevenue({ from, to, groupBy }),
        reportApi.getLoadFactor({ from, to }),
        reportApi.getSnapshots({ snapshotType: 'DAILY', from, to }),
      ]);

      setRevenueItems(Array.isArray(revRes?.items) ? revRes.items : []);
      setLoadFactorData(
        lfRes || {
          soldSeats: 0,
          totalSeats: 0,
          loadFactor: 0,
        }
      );
      setSnapshots(Array.isArray(snapRes) ? snapRes : Array.isArray(snapRes?.items) ? snapRes.items : []);
    } catch (err) {
      setRevenueItems([]);
      setLoadFactorData({ soldSeats: 0, totalSeats: 0, loadFactor: 0 });
      setSnapshots([]);
      showToast(err.message || 'Không thể tải dữ liệu phân tích báo cáo từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [groupBy, showToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const revenueColumns = [
    {
      header: groupBy === 'airline' ? 'Hãng hàng không' : groupBy === 'route' ? 'Tuyến bay' : 'Ngày',
      accessor: 'key',
      render: (item) => <strong style={{ color: 'var(--navy)' }}>{item.key}</strong>,
    },
    {
      header: 'Số đơn đặt chỗ hoàn tất',
      accessor: 'bookingCount',
      align: 'right',
    },
    {
      header: 'Doanh thu thuần',
      accessor: 'revenue',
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
      accessor: 'snapshotType',
      render: (item) => <Badge variant="info">{item.snapshotType}</Badge>,
    },
    {
      header: 'Khoảng thời gian',
      accessor: 'periodStart',
      render: (item) => `${formatDateTime(item.periodStart)} — ${formatDateTime(item.periodEnd)}`,
    },
    {
      header: 'Thời điểm sinh Snapshot',
      accessor: 'generatedAt',
      render: (item) => formatDateTime(item.generatedAt),
    },
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h2 className="page-main-title">Báo Cáo Phân Tích & CQRS Read Model (Reports)</h2>
          <p className="page-description">Truy vấn Read Model phân tích doanh thu, tỷ lệ ghế và lịch sử snapshot tổng hợp</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={loadReports} disabled={isLoading}>
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
        </div>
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
          <div className="filter-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '13px' }}>
              <Filter size={16} color="var(--primary)" />
              <span>Nhóm doanh thu theo:</span>
            </div>
            <select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value)}
              style={{ width: '200px' }}
            >
              <option value="airline">Theo Hãng bay (Airline)</option>
              <option value="route">Theo Tuyến bay (Route)</option>
              <option value="day">Theo Ngày (Day)</option>
            </select>
          </div>

          <DataTable
            columns={revenueColumns}
            data={revenueItems}
            isLoading={isLoading}
            emptyMessage="Chưa có dữ liệu doanh thu."
          />
        </div>
      )}

      {activeTab === 'loadFactor' && (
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
      )}

      {activeTab === 'snapshots' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <DataTable
            columns={snapshotColumns}
            data={snapshots}
            isLoading={isLoading}
            emptyMessage="Chưa có snapshot nào được tạo."
          />
        </div>
      )}
    </div>
  );
}

