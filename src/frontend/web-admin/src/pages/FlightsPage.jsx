import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  RefreshCw,
  Edit,
  Trash2,
  Clock,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import catalogApi from '../api/catalogApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDateTime, getFlightStatusMeta } from '../utils/formatters';
import './CommonPage.css';

export default function FlightsPage() {
  const [flights, setFlights] = useState([]);
  const [airports, setAirports] = useState([]);
  const [airlines, setAirlines] = useState([]);
  const [planes, setPlanes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [selectedFlight, setSelectedFlight] = useState(null);
  const [formData, setFormData] = useState({
    flightNumber: '',
    airlineId: '',
    planeId: '',
    departureAirportId: '',
    arrivalAirportId: '',
    departureTime: '',
    arrivalTime: '',
    basePriceEconomy: '1200000',
    basePriceBusiness: '3500000',
  });
  const [statusData, setStatusData] = useState({ status: 'DELAYED', reason: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { showToast } = useToastStore();

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [flightsRes, airportsRes, airlinesRes, planesRes] = await Promise.all([
        catalogApi.getFlights({
          page,
          pageSize: 10,
          flightNumber: search || undefined,
          status: statusFilter || undefined,
        }),
        catalogApi.getAirports({ pageSize: 100 }),
        catalogApi.getAirlines({ pageSize: 100 }),
        catalogApi.getPlanes({ pageSize: 100 }),
      ]);

      const apiAirports = Array.isArray(airportsRes?.items)
        ? airportsRes.items
        : Array.isArray(airportsRes)
        ? airportsRes
        : [];
      setAirports(apiAirports);

      const apiAirlines = Array.isArray(airlinesRes?.items)
        ? airlinesRes.items
        : Array.isArray(airlinesRes)
        ? airlinesRes
        : [];
      setAirlines(apiAirlines);

      const apiPlanes = Array.isArray(planesRes?.items)
        ? planesRes.items
        : Array.isArray(planesRes)
        ? planesRes
        : [];
      setPlanes(apiPlanes);

      const apiFlights = Array.isArray(flightsRes?.items)
        ? flightsRes.items
        : Array.isArray(flightsRes)
        ? flightsRes
        : [];
      setFlights(apiFlights);
      setTotalPages(flightsRes?.totalPages || 1);
      setTotalItems(flightsRes?.totalItems ?? apiFlights.length);
    } catch (err) {
      setFlights([]);
      setTotalPages(1);
      setTotalItems(0);
      showToast(err.message || 'Không thể tải danh sách chuyến bay từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenCreate = () => {
    const now = new Date();
    const dep = new Date(now.getTime() + 24 * 3600 * 1000).toISOString().slice(0, 16);
    const arr = new Date(now.getTime() + 26 * 3600 * 1000).toISOString().slice(0, 16);

    setFormData({
      flightNumber: '',
      airlineId: airlines[0]?.id || '',
      planeId: planes[0]?.id || '',
      departureAirportId: airports[0]?.id || '',
      arrivalAirportId: airports[1]?.id || '',
      departureTime: dep,
      arrivalTime: arr,
      basePriceEconomy: '1200000',
      basePriceBusiness: '3500000',
    });
    setIsCreateModalOpen(true);
  };

  const handleOpenEdit = (flight) => {
    setSelectedFlight(flight);
    setFormData({
      ...formData,
      departureTime: flight.departureTime ? flight.departureTime.slice(0, 16) : '',
      arrivalTime: flight.arrivalTime ? flight.arrivalTime.slice(0, 16) : '',
      basePriceEconomy: flight.basePriceEconomy,
      basePriceBusiness: flight.basePriceBusiness,
    });
    setIsEditModalOpen(true);
  };

  const handleOpenStatus = (flight) => {
    setSelectedFlight(flight);
    setStatusData({ status: flight.status === 'SCHEDULED' ? 'DELAYED' : 'BOARDING', reason: '' });
    setIsStatusModalOpen(true);
  };

  const handleOpenDelete = (flight) => {
    setSelectedFlight(flight);
    setIsDeleteModalOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (formData.departureAirportId === formData.arrivalAirportId) {
      showToast('Sân bay khởi hành và sân bay đến không được trùng nhau!', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      await catalogApi.createFlight({
        ...formData,
        departureTime: new Date(formData.departureTime).toISOString(),
        arrivalTime: new Date(formData.arrivalTime).toISOString(),
      });
      showToast('Đã khởi tạo chuyến bay mới! Hệ thống Saga đã phát event sinh sơ đồ ghế.', 'success');
      setIsCreateModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err.message || 'Không thể khởi tạo chuyến bay mới.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await catalogApi.updateFlight(selectedFlight.id, {
        departureTime: new Date(formData.departureTime).toISOString(),
        arrivalTime: new Date(formData.arrivalTime).toISOString(),
        basePriceEconomy: formData.basePriceEconomy,
        basePriceBusiness: formData.basePriceBusiness,
      });
      showToast('Đã cập nhật lịch trình và giá vé!', 'success');
      setIsEditModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật chuyến bay.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await catalogApi.updateFlightStatus(selectedFlight.id, statusData.status, statusData.reason);
      if (statusData.status === 'DEPARTED') {
        showToast('Chuyến bay đã DEPARTED! Toàn bộ ghế chưa bán đã được tự động khóa vĩnh viễn.', 'success');
      } else {
        showToast(`Đã chuyển trạng thái chuyến bay sang ${statusData.status}!`, 'success');
      }
      setIsStatusModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err.message || 'Không thể chuyển trạng thái chuyến bay.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setIsSubmitting(true);
    try {
      await catalogApi.deleteFlight(selectedFlight.id);
      showToast('Đã soft delete chuyến bay thành công.', 'success');
      setIsDeleteModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err.message || 'Không thể xóa chuyến bay.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getAirportCode = (id, embeddedAirport) => {
    if (embeddedAirport?.iataCode) return embeddedAirport.iataCode;
    const a = airports.find((item) => item.id === id);
    return a ? a.iataCode : id;
  };

  const columns = [
    {
      header: 'Số hiệu chuyến bay',
      accessor: 'flightNumber',
      render: (item) => (
        <div>
          <strong style={{ fontSize: '15px', color: 'var(--primary-dark)' }}>{item.flightNumber}</strong>
        </div>
      ),
    },
    {
      header: 'Tuyến bay',
      sortKey: 'departureAirportId',
      render: (item) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
          <span>{getAirportCode(item.departureAirportId, item.departureAirport)}</span>
          <ArrowRight size={14} color="var(--primary)" />
          <span>{getAirportCode(item.arrivalAirportId, item.arrivalAirport)}</span>
        </div>
      ),
    },
    {
      header: 'Lịch trình bay',
      accessor: 'departureTime',
      render: (item) => (
        <div style={{ fontSize: '12.5px', lineHeight: 1.4 }}>
          <div>Đi: {formatDateTime(item.departureTime)}</div>
          <div style={{ color: 'var(--text-muted)' }}>Đến: {formatDateTime(item.arrivalTime)}</div>
        </div>
      ),
    },
    {
      header: 'Giá vé cơ sở',
      accessor: 'basePriceEconomy',
      render: (item) => (
        <div style={{ fontSize: '12.5px' }}>
          <div>Eco: <strong>{formatCurrency(item.basePriceEconomy)}</strong></div>
          <div style={{ color: 'var(--gold)' }}>Bus: <strong>{formatCurrency(item.basePriceBusiness)}</strong></div>
        </div>
      ),
    },
    {
      header: 'Trạng thái',
      accessor: 'status',
      render: (item) => {
        const meta = getFlightStatusMeta(item.status);
        return <Badge variant={meta.variant} withDot>{meta.label}</Badge>;
      },
    },
    {
      header: 'Thao tác',
      align: 'right',
      sortable: false,
      render: (item) => (
        <div className="table-actions">
          <button
            type="button"
            className="action-btn action-primary"
            onClick={() => handleOpenStatus(item)}
            title="Đổi trạng thái chuyến bay (Delay / Boarding / Departed)"
          >
            <Clock size={15} />
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() => handleOpenEdit(item)}
            title="Chỉnh sửa giờ bay & giá vé"
            disabled={item.status === 'DEPARTED'}
          >
            <Edit size={15} />
          </button>
          <button
            type="button"
            className="action-btn action-danger"
            onClick={() => handleOpenDelete(item)}
            title="Hủy chuyến / Xóa"
            disabled={item.status === 'DEPARTED'}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h2 className="page-main-title">Lịch Trình Chuyến Bay (Flights)</h2>
          <p className="page-description">Quản lý các chuyến bay theo thời gian thực, điều chỉnh trạng thái cất cánh và giá vé</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={loadData} disabled={isLoading}>
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleOpenCreate}>
            <Plus size={16} />
            <span>Lên lịch chuyến bay mới</span>
          </button>
        </div>
      </div>

      <div className="filter-card">
        <div className="filter-item filter-search">
          <input
            type="text"
            placeholder="Tìm theo mã chuyến bay (VD: VN123)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-item">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            <option value="SCHEDULED">Đúng giờ (SCHEDULED)</option>
            <option value="BOARDING">Đang lên máy bay (BOARDING)</option>
            <option value="DELAYED">Bị hoãn (DELAYED)</option>
            <option value="DEPARTED">Đã cất cánh (DEPARTED)</option>
            <option value="CANCELLED">Đã hủy (CANCELLED)</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={flights}
        isLoading={isLoading}
        page={page}
        pageSize={10}
        totalItems={totalItems}
        totalPages={totalPages}
        onPageChange={(p) => setPage(p)}
        emptyMessage="Chưa có chuyến bay nào được lên lịch."
      />

      {/* Modal Thêm Chuyến Bay */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Lên Lịch Chuyến Bay Mới"
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsCreateModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleCreateSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang khởi tạo...' : 'Tạo chuyến bay'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Mã chuyến bay <span className="required-mark">*</span></label>
              <input
                type="text"
                placeholder="VD: VN123"
                value={formData.flightNumber}
                onChange={(e) => setFormData({ ...formData, flightNumber: e.target.value.toUpperCase() })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Hãng hàng không <span className="required-mark">*</span></label>
              <select
                value={formData.airlineId}
                onChange={(e) => setFormData({ ...formData, airlineId: e.target.value })}
                required
              >
                <option value="">-- Chọn hãng --</option>
                {airlines.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.code})</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Tàu bay khai thác <span className="required-mark">*</span></label>
              <select
                value={formData.planeId}
                onChange={(e) => setFormData({ ...formData, planeId: e.target.value })}
                required
              >
                <option value="">-- Chọn máy bay --</option>
                {planes.map((p) => (
                  <option key={p.id} value={p.id}>{p.registrationCode || p.model} ({p.maxSeats ?? p.seatCapacity ?? p.totalSeats} chỗ)</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Sân bay cất cánh <span className="required-mark">*</span></label>
              <select
                value={formData.departureAirportId}
                onChange={(e) => setFormData({ ...formData, departureAirportId: e.target.value })}
                required
              >
                <option value="">-- Điểm đi --</option>
                {airports.map((ap) => (
                  <option key={ap.id} value={ap.id}>{ap.name} ({ap.iataCode})</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Sân bay hạ cánh <span className="required-mark">*</span></label>
              <select
                value={formData.arrivalAirportId}
                onChange={(e) => setFormData({ ...formData, arrivalAirportId: e.target.value })}
                required
              >
                <option value="">-- Điểm đến --</option>
                {airports.map((ap) => (
                  <option key={ap.id} value={ap.id}>{ap.name} ({ap.iataCode})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Giờ cất cánh dự kiến <span className="required-mark">*</span></label>
              <input
                type="datetime-local"
                value={formData.departureTime}
                onChange={(e) => setFormData({ ...formData, departureTime: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Giờ hạ cánh dự kiến <span className="required-mark">*</span></label>
              <input
                type="datetime-local"
                value={formData.arrivalTime}
                onChange={(e) => setFormData({ ...formData, arrivalTime: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Giá vé Phổ thông (Economy) <span className="required-mark">*</span></label>
              <input
                type="number"
                min={0}
                step={10000}
                value={formData.basePriceEconomy}
                onChange={(e) => setFormData({ ...formData, basePriceEconomy: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Giá vé Thương gia (Business) <span className="required-mark">*</span></label>
              <input
                type="number"
                min={0}
                step={10000}
                value={formData.basePriceBusiness}
                onChange={(e) => setFormData({ ...formData, basePriceBusiness: e.target.value })}
                required
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Sửa Giờ & Giá Vé */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title={`Điều chỉnh Chuyến bay ${selectedFlight?.flightNumber}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsEditModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleEditSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang lưu...' : 'Lưu điều chỉnh'}
            </button>
          </>
        }
      >
        <form onSubmit={handleEditSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Giờ cất cánh mới</label>
              <input
                type="datetime-local"
                value={formData.departureTime}
                onChange={(e) => setFormData({ ...formData, departureTime: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Giờ hạ cánh mới</label>
              <input
                type="datetime-local"
                value={formData.arrivalTime}
                onChange={(e) => setFormData({ ...formData, arrivalTime: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Giá vé Phổ thông</label>
              <input
                type="number"
                value={formData.basePriceEconomy}
                onChange={(e) => setFormData({ ...formData, basePriceEconomy: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Giá vé Thương gia</label>
              <input
                type="number"
                value={formData.basePriceBusiness}
                onChange={(e) => setFormData({ ...formData, basePriceBusiness: e.target.value })}
                required
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Chuyển Trạng Thái Vận Hành */}
      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title={`Chuyển trạng thái vận hành ${selectedFlight?.flightNumber}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsStatusModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleStatusSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật trạng thái'}
            </button>
          </>
        }
      >
        <form onSubmit={handleStatusSubmit}>
          <div className="form-group">
            <label className="form-label">Trạng thái mới</label>
            <select
              value={statusData.status}
              onChange={(e) => setStatusData({ ...statusData, status: e.target.value })}
            >
              <option value="SCHEDULED">Đúng giờ (SCHEDULED)</option>
              <option value="DELAYED">Bị hoãn chuyến (DELAYED)</option>
              <option value="BOARDING">Đang mở cửa lên máy bay (BOARDING)</option>
              <option value="DEPARTED">Đã cất cánh (DEPARTED - Khóa ghế toàn diện)</option>
              <option value="CANCELLED">Hủy chuyến bay (CANCELLED)</option>
            </select>
          </div>
          {statusData.status === 'DEPARTED' && (
            <div style={{ padding: '12px', backgroundColor: 'var(--warning-light)', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(245, 158, 11, 0.3)', marginBottom: '16px', fontSize: '13px', color: '#92400E' }}>
              <AlertTriangle size={16} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '6px' }} />
              <strong>Cảnh báo nghiệp vụ SRS:</strong> Khi chuyển sang <code>DEPARTED</code>, hệ thống sẽ phát sự kiện <code>FlightDeparted</code>, tự động khóa toàn bộ ghế và vé chưa sử dụng của chuyến bay. Thao tác này không thể hoàn tác!
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Lý do điều chỉnh</label>
            <input
              type="text"
              placeholder="VD: Thời tiết xấu tại sân bay đến / Đã cất cánh đúng giờ"
              value={statusData.reason}
              onChange={(e) => setStatusData({ ...statusData, reason: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Xác nhận hủy / xóa chuyến bay"
        message={`Bạn có chắc chắn muốn xóa chuyến bay ${selectedFlight?.flightNumber}? Chỉ có thể xóa chuyến bay chưa phát sinh booking đã thanh toán.`}
        confirmText="Xác nhận xóa"
        isLoading={isSubmitting}
      />
    </div>
  );
}

