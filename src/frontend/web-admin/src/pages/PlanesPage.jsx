import React, { useState, useEffect, useCallback } from 'react';
import { Plus, RefreshCw, Trash2, Wrench, Edit } from 'lucide-react';
import catalogApi from '../api/catalogApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToastStore } from '../stores/useToastStore';
import './CommonPage.css';

const buildCabinLayout = (maxSeats) => {
  const totalSeats = Number(maxSeats);
  const totalRows = Math.ceil(totalSeats / 6);
  const rows = [];
  let currentSeats = 0;
  for (let r = 1; r <= totalRows; r++) {
    const isBusiness = r <= 4;
    const rowSeats = [];
    const cols = ['A', 'B', 'C', 'D', 'E', 'F'];
    for (const col of cols) {
      if (currentSeats < totalSeats) {
        rowSeats.push({
          number: `${r}${col}`,
          cabinClass: isBusiness ? 'BUSINESS' : 'ECONOMY',
        });
        currentSeats++;
      }
    }
    rows.push({ row: r, seats: rowSeats });
  }
  return { rows };
};

export default function PlanesPage() {
  const [planes, setPlanes] = useState([]);
  const [airlines, setAirlines] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [selectedPlane, setSelectedPlane] = useState(null);
  const [formData, setFormData] = useState({
    airlineId: '',
    registrationCode: '',
    maxSeats: 180,
  });
  const [statusData, setStatusData] = useState({ status: 'MAINTENANCE', reason: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { showToast } = useToastStore();

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [planesRes, airlinesRes] = await Promise.all([
        catalogApi.getPlanes({
          page,
          pageSize: 10,
          keyword: search || undefined,
          status: statusFilter || undefined,
        }),
        catalogApi.getAirlines({ pageSize: 100 }),
      ]);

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
      setTotalPages(planesRes?.totalPages || 1);
      setTotalItems(planesRes?.totalItems ?? apiPlanes.length);
    } catch (err) {
      setPlanes([]);
      setTotalPages(1);
      setTotalItems(0);
      showToast(err.message || 'Không thể tải danh sách đội tàu bay từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenCreate = () => {
    setSelectedPlane(null);
    setFormData({
      airlineId: airlines[0]?.id || '',
      registrationCode: '',
      maxSeats: 180,
    });
    setIsCreateModalOpen(true);
  };

  const handleOpenEdit = (plane) => {
    setSelectedPlane(plane);
    setFormData({
      airlineId: plane.airlineId || airlines[0]?.id || '',
      registrationCode: plane.registrationCode || '',
      maxSeats: plane.maxSeats || 180,
    });
    setIsCreateModalOpen(true);
  };

  const handleOpenStatus = (plane) => {
    setSelectedPlane(plane);
    setStatusData({ status: plane.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE', reason: '' });
    setIsStatusModalOpen(true);
  };

  const handleOpenDelete = (plane) => {
    setSelectedPlane(plane);
    setIsDeleteModalOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!formData.airlineId || !formData.registrationCode.trim()) {
      showToast('Vui lòng nhập đầy đủ hãng hàng không và số hiệu đăng ký.', 'warning');
      return;
    }

    setIsSubmitting(true);
    const maxSeatsNum = Number(formData.maxSeats);
    const keepExistingLayout =
      selectedPlane &&
      Number(selectedPlane.maxSeats) === maxSeatsNum &&
      selectedPlane.cabinLayout &&
      typeof selectedPlane.cabinLayout === 'object' &&
      Object.keys(selectedPlane.cabinLayout).length > 0;

    const payload = {
      airlineId: formData.airlineId,
      registrationCode: formData.registrationCode.trim().toUpperCase(),
      maxSeats: maxSeatsNum,
      cabinLayout: keepExistingLayout ? selectedPlane.cabinLayout : buildCabinLayout(maxSeatsNum),
    };

    try {
      if (selectedPlane) {
        await catalogApi.updatePlane(selectedPlane.id, payload);
        showToast(`Đã cập nhật thông tin máy bay ${payload.registrationCode}!`, 'success');
      } else {
        await catalogApi.createPlane(payload);
        showToast('Đã thêm máy bay mới vào hệ thống!', 'success');
      }
      setIsCreateModalOpen(false);
      loadData();
    } catch (err) {
      showToast(
        err.message || (selectedPlane ? 'Không thể cập nhật thông tin máy bay.' : 'Không thể thêm máy bay mới.'),
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await catalogApi.updatePlaneStatus(selectedPlane.id, statusData.status, statusData.reason);
      showToast('Đã cập nhật trạng thái máy bay!', 'success');
      setIsStatusModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật trạng thái máy bay.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setIsSubmitting(true);
    try {
      await catalogApi.deletePlane(selectedPlane.id);
      showToast('Đã soft delete máy bay!', 'success');
      setIsDeleteModalOpen(false);
      loadData();
    } catch (err) {
      showToast(err.message || 'Không thể xóa máy bay.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Số hiệu đăng ký',
      render: (item) => <strong style={{ color: 'var(--navy)', fontSize: '14.5px' }}>{item.registrationCode}</strong>,
    },
    {
      header: 'Hãng sở hữu',
      render: (item) => {
        const found = airlines.find((a) => a.id === item.airlineId);
        return found ? found.name : item.airlineId;
      },
    },
    {
      header: 'Sức chứa ghế',
      render: (item) => <span><strong>{item.maxSeats}</strong> ghế</span>,
    },
    {
      header: 'Trạng thái kỹ thuật',
      render: (item) => {
        const variant = item.status === 'ACTIVE' ? 'success' : item.status === 'MAINTENANCE' ? 'warning' : 'neutral';
        const label = item.status === 'ACTIVE' ? 'Sẵn sàng bay' : item.status === 'MAINTENANCE' ? 'Bảo dưỡng' : 'Ngưng bay';
        return <Badge variant={variant} withDot>{label}</Badge>;
      },
    },
    {
      header: 'Thao tác',
      align: 'right',
      render: (item) => (
        <div className="table-actions">
          <button
            type="button"
            className="action-btn"
            onClick={() => handleOpenEdit(item)}
            title="Chỉnh sửa thông tin máy bay"
          >
            <Edit size={15} />
          </button>
          <button
            type="button"
            className="action-btn action-primary"
            onClick={() => handleOpenStatus(item)}
            title="Đổi trạng thái bảo dưỡng"
          >
            <Wrench size={15} />
          </button>
          <button
            type="button"
            className="action-btn action-danger"
            onClick={() => handleOpenDelete(item)}
            title="Xóa máy bay"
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
          <h2 className="page-main-title">Đội Tàu Bay (Planes & Fleet)</h2>
          <p className="page-description">Quản lý mã đăng ký máy bay, cấu hình khoang ghế và tình trạng bảo dưỡng</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={loadData} disabled={isLoading}>
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleOpenCreate}>
            <Plus size={16} />
            <span>Thêm máy bay mới</span>
          </button>
        </div>
      </div>

      <div className="filter-card">
        <div className="filter-item filter-search">
          <input
            type="text"
            placeholder="Tìm theo số hiệu máy bay (VD: VN-A899)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-item">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Sẵn sàng khai thác (ACTIVE)</option>
            <option value="MAINTENANCE">Đang bảo dưỡng định kỳ (MAINTENANCE)</option>
            <option value="RETIRED">Nghỉ hưu (RETIRED)</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={planes}
        isLoading={isLoading}
        page={page}
        pageSize={10}
        totalItems={totalItems}
        totalPages={totalPages}
        onPageChange={(p) => setPage(p)}
        emptyMessage="Chưa có dữ liệu máy bay."
      />

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title={selectedPlane ? `Chỉnh sửa máy bay ${selectedPlane.registrationCode}` : 'Thêm Máy Bay Vào Đội Bay'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsCreateModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleCreateSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang lưu...' : selectedPlane ? 'Lưu thay đổi' : 'Thêm máy bay'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit}>
          <div className="form-group">
            <label className="form-label">Hãng hàng không chủ quản <span className="required-mark">*</span></label>
            <select
              value={formData.airlineId}
              onChange={(e) => setFormData({ ...formData, airlineId: e.target.value })}
              required
            >
              <option value="">-- Chọn hãng bay --</option>
              {airlines.map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.code})</option>
              ))}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Số hiệu đăng ký <span className="required-mark">*</span></label>
              <input
                type="text"
                placeholder="VD: VN-A899"
                value={formData.registrationCode}
                onChange={(e) => setFormData({ ...formData, registrationCode: e.target.value.toUpperCase() })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Tổng số ghế khoang <span className="required-mark">*</span></label>
              <input
                type="number"
                min={50}
                max={500}
                value={formData.maxSeats}
                onChange={(e) => setFormData({ ...formData, maxSeats: e.target.value })}
                required
              />
            </div>
          </div>
          <span className="form-hint">
            * Sơ đồ ghế (Cabin Layout) sẽ được tự động thiết lập với 24 ghế Thương gia (Business - Hàng 1-4) và các ghế còn lại là Phổ thông (Economy).
          </span>
        </form>
      </Modal>

      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title={`Chuyển trạng thái máy bay ${selectedPlane?.registrationCode}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsStatusModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleStatusSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang cập nhật...' : 'Lưu trạng thái'}
            </button>
          </>
        }
      >
        <form onSubmit={handleStatusSubmit}>
          <div className="form-group">
            <label className="form-label">Trạng thái kỹ thuật</label>
            <select
              value={statusData.status}
              onChange={(e) => setStatusData({ ...statusData, status: e.target.value })}
            >
              <option value="ACTIVE">Sẵn sàng bay (ACTIVE)</option>
              <option value="MAINTENANCE">Bảo dưỡng định kỳ (MAINTENANCE)</option>
              <option value="RETIRED">Ngưng bay / Đã thanh lý (RETIRED)</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Ghi chú lý do</label>
            <input
              type="text"
              placeholder="VD: Kiểm tra động cơ định kỳ cấp A"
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
        title="Xác nhận xóa máy bay"
        message={`Bạn có chắc chắn muốn xóa máy bay "${selectedPlane?.registrationCode}" khỏi hệ thống? Máy bay đã gán cho chuyến bay hoạt động sẽ không thể xóa.`}
        confirmText="Xác nhận xóa"
        isLoading={isSubmitting}
      />
    </div>
  );
}

