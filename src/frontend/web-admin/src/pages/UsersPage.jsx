import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Shield, UserCog, Trash2 } from 'lucide-react';
import userApi from '../api/userApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToastStore } from '../stores/useToastStore';
import { formatDateTime, getUserStatusMeta } from '../utils/formatters';
import './CommonPage.css';

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Modals state
  const [selectedUser, setSelectedUser] = useState(null);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [roleValue, setRoleValue] = useState('PASSENGER');
  const [statusValue, setStatusValue] = useState('ACTIVE');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { showToast } = useToastStore();

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await userApi.getUsers({
        page,
        pageSize: 10,
        email: search || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
      });

      const items = res && Array.isArray(res.items) ? res.items : Array.isArray(res) ? res : [];
      setUsers(items);
      setTotalPages(res?.totalPages || 1);
      setTotalItems(res?.totalItems ?? items.length);
    } catch (err) {
      setUsers([]);
      setTotalPages(1);
      setTotalItems(0);
      showToast(err.message || 'Không thể tải danh sách người dùng từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [page, search, roleFilter, statusFilter, showToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleOpenRole = (user) => {
    setSelectedUser(user);
    setRoleValue(user.role === 'GATE_AGENT' ? 'GATE_AGENT' : 'PASSENGER');
    setIsRoleModalOpen(true);
  };

  const handleOpenStatus = (user) => {
    setSelectedUser(user);
    setStatusValue(user.status);
    setIsStatusModalOpen(true);
  };

  const handleOpenDelete = (user) => {
    setSelectedUser(user);
    setIsDeleteModalOpen(true);
  };

  const handleRoleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await userApi.updateUserRole(selectedUser.id, roleValue, 'Admin RBAC assignment');
      showToast(`Đã gán vai trò ${roleValue} cho người dùng ${selectedUser.email}!`, 'success');
      setIsRoleModalOpen(false);
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật vai trò người dùng.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await userApi.updateUserStatus(selectedUser.id, statusValue, 'Admin account status update');
      showToast(`Đã cập nhật trạng thái người dùng sang ${statusValue}!`, 'success');
      setIsStatusModalOpen(false);
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật trạng thái tài khoản.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setIsSubmitting(true);
    try {
      await userApi.deleteUser(selectedUser.id);
      showToast('Đã soft delete người dùng.', 'success');
      setIsDeleteModalOpen(false);
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Không thể xóa người dùng.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Họ tên & Email',
      sortKey: 'fullName',
      render: (item) => (
        <div>
          <strong style={{ fontSize: '14px', color: 'var(--navy)' }}>{item.fullName || 'Chưa cập nhật tên'}</strong>
          <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>{item.email}</div>
        </div>
      ),
    },
    {
      header: 'Số điện thoại',
      accessor: 'phone',
      render: (item) => item.phone || '—',
    },
    {
      header: 'Vai trò (RBAC)',
      sortKey: 'role',
      render: (item) => {
        const isAdm = item.role === 'ADMIN';
        const isGate = item.role === 'GATE_AGENT';
        const variant = isAdm ? 'danger' : isGate ? 'info' : 'neutral';
        return <Badge variant={variant} withDot>{item.role}</Badge>;
      },
    },
    {
      header: 'Trạng thái',
      sortKey: 'status',
      render: (item) => {
        const meta = getUserStatusMeta(item.status);
        return <Badge variant={meta.variant} withDot>{meta.label}</Badge>;
      },
    },
    {
      header: 'Ngày đăng ký',
      sortKey: 'createdAt',
      render: (item) => formatDateTime(item.createdAt),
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
            onClick={() => handleOpenRole(item)}
            title="Phân quyền (ADMIN / GATE_AGENT / PASSENGER)"
          >
            <Shield size={15} />
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() => handleOpenStatus(item)}
            title="Đổi trạng thái tài khoản"
          >
            <UserCog size={15} />
          </button>
          <button
            type="button"
            className="action-btn action-danger"
            onClick={() => handleOpenDelete(item)}
            title="Xóa tài khoản"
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
          <h2 className="page-main-title">Quản Lý Người Dùng & Phân Quyền (RBAC)</h2>
          <p className="page-description">Quản lý tài khoản hành khách, nhân viên cổng (Gate Agent) và cấp quyền quản trị</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={loadUsers} disabled={isLoading}>
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      <div className="filter-card">
        <div className="filter-item filter-search">
          <input
            type="text"
            placeholder="Tìm theo email hoặc họ tên..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-item">
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">Tất cả vai trò (Role)</option>
            <option value="PASSENGER">PASSENGER (Hành khách)</option>
            <option value="GATE_AGENT">GATE_AGENT (Nhân viên cổng)</option>
            <option value="ADMIN">ADMIN (Quản trị viên)</option>
          </select>
        </div>
        <div className="filter-item">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Hoạt động (ACTIVE)</option>
            <option value="PENDING_VERIFICATION">Chờ kích hoạt (PENDING_VERIFICATION)</option>
            <option value="SUSPENDED">Tạm khóa (SUSPENDED)</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={users}
        isLoading={isLoading}
        page={page}
        pageSize={10}
        totalItems={totalItems}
        totalPages={totalPages}
        onPageChange={(p) => setPage(p)}
        emptyMessage="Không tìm thấy người dùng phù hợp."
      />

      {/* Modal Phân Quyền User */}
      <Modal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
        title={`Gán vai trò cho ${selectedUser?.email}`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsRoleModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleRoleSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang lưu...' : 'Lưu quyền'}
            </button>
          </>
        }
      >
        <form onSubmit={handleRoleSubmit}>
          <div className="form-group">
            <label className="form-label">Vai trò RBAC</label>
            <select value={roleValue} onChange={(e) => setRoleValue(e.target.value)}>
              <option value="PASSENGER">PASSENGER — Hành khách mua vé</option>
              <option value="GATE_AGENT">GATE_AGENT — Nhân viên soát vé & Nâng hạng tại quầy</option>
            </select>
            <span className="form-hint">
              * Khi thay đổi role, token tiếp theo của user qua Gateway sẽ mang claim role mới.
            </span>
          </div>
        </form>
      </Modal>

      {/* Modal Đổi Trạng Thái User */}
      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title={`Thay đổi trạng thái tài khoản ${selectedUser?.email}`}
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
            <select value={statusValue} onChange={(e) => setStatusValue(e.target.value)}>
              <option value="ACTIVE">Hoạt động (ACTIVE)</option>
              <option value="SUSPENDED">Tạm khóa tài khoản (SUSPENDED)</option>
              <option value="INACTIVE">Ngừng hoạt động (INACTIVE)</option>
            </select>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Xác nhận xóa tài khoản"
        message={`Bạn có chắc chắn muốn xóa mềm tài khoản "${selectedUser?.email}"?`}
        confirmText="Xóa tài khoản"
        isLoading={isSubmitting}
      />
    </div>
  );
}

