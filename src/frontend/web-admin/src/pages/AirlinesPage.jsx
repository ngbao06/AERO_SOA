import React, { useState, useEffect, useCallback } from 'react';
import { Plus, RefreshCw, Edit, Trash2, Power } from 'lucide-react';
import catalogApi from '../api/catalogApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToastStore } from '../stores/useToastStore';
import './CommonPage.css';

export default function AirlinesPage() {
  const [airlines, setAirlines] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [selectedAirline, setSelectedAirline] = useState(null);
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    country: 'Vietnam',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { showToast } = useToastStore();

  const loadAirlines = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await catalogApi.getAirlines({
        page,
        pageSize: 10,
        keyword: search || undefined,
        status: statusFilter || undefined,
      });

      const items = res && Array.isArray(res.items) ? res.items : Array.isArray(res) ? res : [];
      setAirlines(items);
      setTotalPages(res?.totalPages || 1);
      setTotalItems(res?.totalItems ?? items.length);
    } catch (err) {
      setAirlines([]);
      setTotalPages(1);
      setTotalItems(0);
      showToast(err.message || 'Không thể tải danh sách hãng hàng không từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    loadAirlines();
  }, [loadAirlines]);

  const handleOpenCreate = () => {
    setFormData({ code: '', name: '', country: 'Vietnam' });
    setIsCreateModalOpen(true);
  };

  const handleOpenEdit = (airline) => {
    setSelectedAirline(airline);
    setFormData({ code: airline.code, name: airline.name, country: airline.country });
    setIsEditModalOpen(true);
  };

  const handleToggleStatus = async (airline) => {
    const newStatus = airline.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await catalogApi.updateAirlineStatus(airline.id, newStatus, 'Quản trị viên chuyển trạng thái');
      showToast(`Đã chuyển hãng ${airline.name} sang ${newStatus}!`, 'success');
      loadAirlines();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật trạng thái hãng hàng không.', 'error');
    }
  };

  const handleOpenDelete = (airline) => {
    setSelectedAirline(airline);
    setIsDeleteModalOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await catalogApi.createAirline(formData);
      showToast('Đã thêm hãng hàng không mới!', 'success');
      setIsCreateModalOpen(false);
      loadAirlines();
    } catch (err) {
      showToast(err.message || 'Không thể thêm hãng hàng không.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await catalogApi.updateAirline(selectedAirline.id, {
        name: formData.name,
        country: formData.country,
      });
      showToast('Đã cập nhật thông tin hãng!', 'success');
      setIsEditModalOpen(false);
      loadAirlines();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật thông tin hãng.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setIsSubmitting(true);
    try {
      await catalogApi.deleteAirline(selectedAirline.id);
      showToast('Đã soft delete hãng hàng không!', 'success');
      setIsDeleteModalOpen(false);
      loadAirlines();
    } catch (err) {
      showToast(err.message || 'Không thể xóa hãng hàng không.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Mã IATA',
      accessor: 'code',
      render: (item) => <strong style={{ color: 'var(--primary-dark)', fontSize: '15px' }}>{item.code}</strong>,
    },
    {
      header: 'Tên hãng hàng không',
      accessor: 'name',
      render: (item) => <span style={{ fontWeight: 600 }}>{item.name}</span>,
    },
    {
      header: 'Quốc gia sở tại',
      accessor: 'country',
    },
    {
      header: 'Trạng thái',
      accessor: 'status',
      render: (item) => (
        <Badge variant={item.status === 'ACTIVE' ? 'success' : 'neutral'} withDot>
          {item.status === 'ACTIVE' ? 'Đang hợp tác' : 'Tạm dừng'}
        </Badge>
      ),
    },
    {
      header: 'Thao tác',
      align: 'right',
      sortable: false,
      render: (item) => (
        <div className="table-actions">
          <button
            type="button"
            className="action-btn"
            onClick={() => handleToggleStatus(item)}
            title={item.status === 'ACTIVE' ? 'Tạm dừng hợp tác' : 'Kích hoạt lại'}
          >
            <Power size={15} color={item.status === 'ACTIVE' ? 'var(--warning)' : 'var(--success)'} />
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() => handleOpenEdit(item)}
            title="Sửa thông tin"
          >
            <Edit size={15} />
          </button>
          <button
            type="button"
            className="action-btn action-danger"
            onClick={() => handleOpenDelete(item)}
            title="Xóa hãng"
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
          <h2 className="page-main-title">Hãng Hàng Không Đối Tác (Airlines)</h2>
          <p className="page-description">Quản lý mã hãng IATA, danh sách hãng bay khai thác chuyến</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={loadAirlines}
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
            <span>Thêm hãng bay</span>
          </button>
        </div>
      </div>

      <div className="filter-card">
        <div className="filter-item filter-search">
          <input
            type="text"
            placeholder="Tìm theo tên hãng hoặc mã code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-item">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hợp tác (ACTIVE)</option>
            <option value="INACTIVE">Tạm dừng (INACTIVE)</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={airlines}
        isLoading={isLoading}
        page={page}
        pageSize={10}
        totalItems={totalItems}
        totalPages={totalPages}
        onPageChange={(p) => setPage(p)}
        emptyMessage="Chưa có hãng hàng không nào."
      />

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Thêm Hãng Hàng Không Mới"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsCreateModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleCreateSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang lưu...' : 'Thêm hãng'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit}>
          <div className="form-group">
            <label className="form-label">Mã hãng IATA (2 ký tự) <span className="required-mark">*</span></label>
            <input
              type="text"
              maxLength={2}
              placeholder="VD: VN"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Tên hãng hàng không <span className="required-mark">*</span></label>
            <input
              type="text"
              placeholder="VD: Vietnam Airlines"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Quốc gia</label>
            <input
              type="text"
              value={formData.country}
              onChange={(e) => setFormData({ ...formData, country: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title={`Chỉnh sửa hãng ${selectedAirline?.name}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsEditModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleEditSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </>
        }
      >
        <form onSubmit={handleEditSubmit}>
          <div className="form-group">
            <label className="form-label">Tên hãng hàng không <span className="required-mark">*</span></label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Quốc gia</label>
            <input
              type="text"
              value={formData.country}
              onChange={(e) => setFormData({ ...formData, country: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Xác nhận xóa hãng"
        message={`Bạn có chắc chắn muốn xóa hãng "${selectedAirline?.name}" (${selectedAirline?.code})?`}
        confirmText="Xóa hãng"
        isLoading={isSubmitting}
      />
    </div>
  );
}

