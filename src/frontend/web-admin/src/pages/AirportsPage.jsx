import React, { useState, useEffect, useCallback } from 'react';
import { Plus, RefreshCw, Edit, Trash2, ShieldAlert } from 'lucide-react';
import catalogApi from '../api/catalogApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToastStore } from '../stores/useToastStore';
import './CommonPage.css';

export default function AirportsPage() {
  const [airports, setAirports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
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

  const [selectedAirport, setSelectedAirport] = useState(null);
  const [formData, setFormData] = useState({
    iataCode: '',
    icaoCode: '',
    name: '',
    city: '',
    country: 'Vietnam',
    timezone: 'Asia/Ho_Chi_Minh',
  });
  const [statusData, setStatusData] = useState({ status: 'UNDER_MAINTENANCE', reason: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { showToast } = useToastStore();

  const loadAirports = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await catalogApi.getAirports({
        page,
        pageSize: 10,
        keyword: search || undefined,
        status: statusFilter || undefined,
        includeDeleted: false,
      });

      const items = res && Array.isArray(res.items) ? res.items : Array.isArray(res) ? res : [];
      setAirports(items);
      setTotalPages(res?.totalPages || 1);
      setTotalItems(res?.totalItems ?? items.length);
    } catch (err) {
      setAirports([]);
      setTotalPages(1);
      setTotalItems(0);
      showToast(err.message || 'Không thể tải danh sách sân bay từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    loadAirports();
  }, [loadAirports]);

  const handleOpenCreate = () => {
    setFormData({
      iataCode: '',
      icaoCode: '',
      name: '',
      city: '',
      country: 'Vietnam',
      timezone: 'Asia/Ho_Chi_Minh',
    });
    setIsCreateModalOpen(true);
  };

  const handleOpenEdit = (airport) => {
    setSelectedAirport(airport);
    setFormData({
      iataCode: airport.iataCode,
      icaoCode: airport.icaoCode,
      name: airport.name,
      city: airport.city,
      country: airport.country,
      timezone: airport.timezone,
    });
    setIsEditModalOpen(true);
  };

  const handleOpenStatus = (airport) => {
    setSelectedAirport(airport);
    setStatusData({ status: airport.status === 'ACTIVE' ? 'UNDER_MAINTENANCE' : 'ACTIVE', reason: '' });
    setIsStatusModalOpen(true);
  };

  const handleOpenDelete = (airport) => {
    setSelectedAirport(airport);
    setIsDeleteModalOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await catalogApi.createAirport(formData);
      showToast('Đã thêm sân bay mới thành công!', 'success');
      setIsCreateModalOpen(false);
      loadAirports();
    } catch (err) {
      showToast(err.message || 'Không thể thêm sân bay mới.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await catalogApi.updateAirport(selectedAirport.id, {
        name: formData.name,
        city: formData.city,
        country: formData.country,
        timezone: formData.timezone,
      });
      showToast('Đã cập nhật thông tin sân bay thành công!', 'success');
      setIsEditModalOpen(false);
      loadAirports();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật thông tin sân bay.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await catalogApi.updateAirportStatus(selectedAirport.id, statusData.status, statusData.reason);
      showToast('Đã cập nhật trạng thái sân bay!', 'success');
      setIsStatusModalOpen(false);
      loadAirports();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật trạng thái sân bay.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setIsSubmitting(true);
    try {
      await catalogApi.deleteAirport(selectedAirport.id);
      showToast('Đã soft delete sân bay thành công.', 'success');
      setIsDeleteModalOpen(false);
      loadAirports();
    } catch (err) {
      showToast(err.message || 'Không thể xóa sân bay.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Mã IATA / ICAO',
      accessor: 'iataCode',
      render: (item) => (
        <div>
          <strong style={{ fontSize: '14.5px', color: 'var(--primary-dark)' }}>{item.iataCode}</strong>
          <span style={{ color: 'var(--text-light)', marginLeft: '6px', fontSize: '12px' }}>({item.icaoCode})</span>
        </div>
      ),
    },
    {
      header: 'Tên sân bay',
      accessor: 'name',
      render: (item) => <span style={{ fontWeight: 600 }}>{item.name}</span>,
    },
    {
      header: 'Thành phố & Quốc gia',
      accessor: 'city',
      render: (item) => `${item.city}, ${item.country}`,
    },
    {
      header: 'Múi giờ',
      accessor: 'timezone',
    },
    {
      header: 'Trạng thái',
      accessor: 'status',
      render: (item) => {
        const variant = item.status === 'ACTIVE' ? 'success' : item.status === 'UNDER_MAINTENANCE' ? 'warning' : 'neutral';
        const label = item.status === 'ACTIVE' ? 'Hoạt động' : item.status === 'UNDER_MAINTENANCE' ? 'Bảo trì' : 'Ngưng';
        return <Badge variant={variant} withDot>{label}</Badge>;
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
            title="Đổi trạng thái vận hành"
          >
            <ShieldAlert size={15} />
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() => handleOpenEdit(item)}
            title="Chỉnh sửa sân bay"
          >
            <Edit size={15} />
          </button>
          <button
            type="button"
            className="action-btn action-danger"
            onClick={() => handleOpenDelete(item)}
            title="Xóa sân bay (Soft Delete)"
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
          <h2 className="page-main-title">Danh mục Sân bay (Airports)</h2>
          <p className="page-description">Quản lý các điểm cất cánh, hạ cánh và tình trạng bảo trì đường băng</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={loadAirports}
            disabled={isLoading}
          >
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleOpenCreate}
          >
            <Plus size={16} />
            <span>Thêm sân bay mới</span>
          </button>
        </div>
      </div>

      {/* Filter Card */}
      <div className="filter-card">
        <div className="filter-item filter-search">
          <input
            type="text"
            placeholder="Tìm theo mã IATA, tên sân bay, thành phố..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-item">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Hoạt động (ACTIVE)</option>
            <option value="UNDER_MAINTENANCE">Đang bảo trì (UNDER_MAINTENANCE)</option>
            <option value="INACTIVE">Ngừng hoạt động (INACTIVE)</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={airports}
        isLoading={isLoading}
        page={page}
        pageSize={10}
        totalItems={totalItems}
        totalPages={totalPages}
        onPageChange={(p) => setPage(p)}
        emptyMessage="Không tìm thấy sân bay nào phù hợp."
      />

      {/* Modal Thêm Sân Bay */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Thêm Sân bay Mới vào Hệ thống"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Hủy
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCreateSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Đang lưu...' : 'Thêm sân bay'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Mã IATA (3 ký tự) <span className="required-mark">*</span></label>
              <input
                type="text"
                maxLength={3}
                placeholder="VD: HAN"
                value={formData.iataCode}
                onChange={(e) => setFormData({ ...formData, iataCode: e.target.value.toUpperCase() })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Mã ICAO (4 ký tự) <span className="required-mark">*</span></label>
              <input
                type="text"
                maxLength={4}
                placeholder="VD: VVNB"
                value={formData.icaoCode}
                onChange={(e) => setFormData({ ...formData, icaoCode: e.target.value.toUpperCase() })}
                required
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Tên đầy đủ Sân bay <span className="required-mark">*</span></label>
            <input
              type="text"
              placeholder="VD: Sân bay Quốc tế Nội Bài"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Thành phố <span className="required-mark">*</span></label>
              <input
                type="text"
                placeholder="VD: Hà Nội"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Quốc gia <span className="required-mark">*</span></label>
              <input
                type="text"
                value={formData.country}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Múi giờ vận hành</label>
            <input
              type="text"
              value={formData.timezone}
              onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Chỉnh Sửa Sân Bay */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title={`Chỉnh sửa Sân bay ${selectedAirport?.iataCode}`}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsEditModalOpen(false)}
            >
              Hủy
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleEditSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Đang cập nhật...' : 'Lưu thay đổi'}
            </button>
          </>
        }
      >
        <form onSubmit={handleEditSubmit}>
          <div className="form-group">
            <label className="form-label">Tên sân bay <span className="required-mark">*</span></label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Thành phố</label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Quốc gia</label>
              <input
                type="text"
                value={formData.country}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Múi giờ</label>
            <input
              type="text"
              value={formData.timezone}
              onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Đổi Trạng Thái Vận Hành */}
      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title={`Chuyển trạng thái sân bay ${selectedAirport?.iataCode}`}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsStatusModalOpen(false)}
            >
              Hủy
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleStatusSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Đang xử lý...' : 'Cập nhật trạng thái'}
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
              <option value="ACTIVE">Hoạt động bình thường (ACTIVE)</option>
              <option value="UNDER_MAINTENANCE">Đang bảo trì đường băng (UNDER_MAINTENANCE)</option>
              <option value="INACTIVE">Ngừng tiếp nhận chuyến bay (INACTIVE)</option>
            </select>
            <span className="form-hint">
              * Khi bảo trì hoặc ngưng, hệ thống sẽ tự động chặn tạo chuyến bay mới cất/hạ cánh tại sân bay này.
            </span>
          </div>
          <div className="form-group">
            <label className="form-label">Lý do điều chỉnh</label>
            <input
              type="text"
              placeholder="VD: Sửa chữa đường băng số 1"
              value={statusData.reason}
              onChange={(e) => setStatusData({ ...statusData, reason: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Xóa Sân Bay */}
      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Xác nhận xóa sân bay"
        message={`Bạn có chắc chắn muốn xóa sân bay "${selectedAirport?.name} (${selectedAirport?.iataCode})"? Sân bay đang có chuyến bay hoạt động sẽ không thể xóa.`}
        confirmText="Xác nhận xóa"
        isLoading={isSubmitting}
      />
    </div>
  );
}

