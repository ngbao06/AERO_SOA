import React, { useState, useEffect, useCallback } from 'react';
import { Plus, RefreshCw, Layers, Trash2, UserPlus } from 'lucide-react';
import loyaltyApi from '../api/loyaltyApi';
import userApi from '../api/userApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToastStore } from '../stores/useToastStore';
import {
  formatCurrency,
  formatDateTime,
  toLocalDateTimeInputValue,
  fromLocalDateTimeInputValue,
} from '../utils/formatters';
import './CommonPage.css';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function VouchersPage() {
  const [vouchers, setVouchers] = useState([]);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Modals state
  const [isSingleModalOpen, setIsSingleModalOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [assignUserId, setAssignUserId] = useState('');

  const [singleForm, setSingleForm] = useState({
    code: '',
    discountType: 'PERCENT',
    discountValue: '10',
    pointsCost: '500',
    expiresAt: '',
    ownerUserId: '',
  });

  const [bulkForm, setBulkForm] = useState({
    quantity: 50,
    prefix: 'AERO',
    discountType: 'FIXED',
    discountValue: '100000',
    pointsCost: '1000',
    expiresAt: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToastStore();

  const loadVouchers = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await loyaltyApi.getVouchers({ page, pageSize: 10 });
      const items = res && Array.isArray(res.items) ? res.items : Array.isArray(res) ? res : [];
      setVouchers(items);
      setTotalPages(res?.totalPages || 1);
      setTotalItems(res?.totalItems ?? items.length);
    } catch (err) {
      setVouchers([]);
      setTotalPages(1);
      setTotalItems(0);
      showToast(err.message || 'Không thể tải danh sách voucher từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [page, showToast]);

  useEffect(() => {
    loadVouchers();
  }, [loadVouchers]);

  useEffect(() => {
    let active = true;
    userApi
      .getUsers({ page: 1, pageSize: 100, status: 'ACTIVE' })
      .then((res) => {
        if (!active) return;
        const items = res && Array.isArray(res.items) ? res.items : Array.isArray(res) ? res : [];
        setUsers(items);
      })
      .catch(() => {
        // Non-fatal: admin can still enter UID manually
      });
    return () => {
      active = false;
    };
  }, []);

  const handleOpenSingle = () => {
    const nextMonth = toLocalDateTimeInputValue(new Date(Date.now() + 30 * 86400000));
    setSingleForm({
      code: '',
      discountType: 'PERCENT',
      discountValue: '10',
      pointsCost: '500',
      expiresAt: nextMonth,
      ownerUserId: '',
    });
    setIsSingleModalOpen(true);
  };

  const handleOpenAssign = (voucher) => {
    setSelectedVoucher(voucher);
    setAssignUserId('');
    setIsAssignModalOpen(true);
  };

  const handleOpenBulk = () => {
    const nextMonth = toLocalDateTimeInputValue(new Date(Date.now() + 30 * 86400000));
    setBulkForm({
      quantity: 50,
      prefix: 'SEASON',
      discountType: 'FIXED',
      discountValue: '100000',
      pointsCost: '1000',
      expiresAt: nextMonth,
    });
    setIsBulkModalOpen(true);
  };

  const handleOpenDelete = (voucher) => {
    setSelectedVoucher(voucher);
    setIsDeleteModalOpen(true);
  };

  const handleSingleSubmit = async (e) => {
    e.preventDefault();
    const trimmedOwnerId = singleForm.ownerUserId.trim();
    if (trimmedOwnerId && !UUID_REGEX.test(trimmedOwnerId)) {
      showToast('UID người dùng không đúng định dạng UUID.', 'warning');
      return;
    }
    setIsSubmitting(true);
    try {
      await loyaltyApi.createVoucher({
        code: singleForm.code.toUpperCase(),
        discountType: singleForm.discountType,
        discountValue: singleForm.discountValue,
        pointsCost: Number(singleForm.pointsCost || 0),
        expiresAt: fromLocalDateTimeInputValue(singleForm.expiresAt),
        ...(trimmedOwnerId ? { ownerUserId: trimmedOwnerId } : {}),
      });
      showToast(
        trimmedOwnerId
          ? 'Đã tạo voucher, gán cho người dùng và gửi email thông báo qua SMTP!'
          : 'Đã phát hành voucher thành công!',
        'success'
      );
      setIsSingleModalOpen(false);
      loadVouchers();
    } catch (err) {
      showToast(err.message || 'Không thể phát hành voucher.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    const trimmedUserId = assignUserId.trim();
    if (!UUID_REGEX.test(trimmedUserId)) {
      showToast('Vui lòng chọn người dùng hoặc nhập UID đúng định dạng UUID.', 'warning');
      return;
    }
    setIsSubmitting(true);
    try {
      await loyaltyApi.assignVoucher(selectedVoucher.id, trimmedUserId);
      showToast(
        `Đã gán voucher ${selectedVoucher.code} cho người dùng và gửi email thông báo qua SMTP!`,
        'success'
      );
      setIsAssignModalOpen(false);
    } catch (err) {
      showToast(err.message || 'Không thể gán voucher cho người dùng.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await loyaltyApi.createBulkVouchers({
        quantity: Number(bulkForm.quantity),
        prefix: bulkForm.prefix.toUpperCase(),
        discountType: bulkForm.discountType,
        discountValue: bulkForm.discountValue,
        pointsCost: Number(bulkForm.pointsCost || 0),
        expiresAt: fromLocalDateTimeInputValue(bulkForm.expiresAt),
      });
      showToast(`Đã xếp hàng đợi phát hành hàng loạt ${bulkForm.quantity} voucher!`, 'success');
      setIsBulkModalOpen(false);
      loadVouchers();
    } catch (err) {
      showToast(err.message || 'Không thể phát hành hàng loạt voucher.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setIsSubmitting(true);
    try {
      await loyaltyApi.deleteVoucher(selectedVoucher.id);
      showToast('Đã soft delete voucher.', 'success');
      setIsDeleteModalOpen(false);
      loadVouchers();
    } catch (err) {
      showToast(err.message || 'Không thể xóa voucher.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Mã Voucher',
      render: (item) => <strong style={{ color: 'var(--primary-dark)', fontSize: '15px' }}>{item.code}</strong>,
    },
    {
      header: 'Loại & Mức giảm',
      render: (item) => (
        <span>
          {item.discountType === 'PERCENT' ? (
            <strong style={{ color: 'var(--accent)' }}>Giảm {parseFloat(item.discountValue)}%</strong>
          ) : (
            <strong style={{ color: 'var(--primary)' }}>Giảm {formatCurrency(item.discountValue)}</strong>
          )}
        </span>
      ),
    },
    {
      header: 'Điểm cần đổi',
      render: (item) => {
        const pts = Number(item.pointsCost || 0);
        return pts > 0 ? (
          <strong>{pts.toLocaleString('vi-VN')} điểm</strong>
        ) : (
          <Badge variant="info">Quà tặng (0 điểm)</Badge>
        );
      },
    },
    {
      header: 'Hạn sử dụng',
      render: (item) => {
        const isExpired = item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now();
        return (
          <span>
            {formatDateTime(item.expiresAt)}{' '}
            {isExpired && <Badge variant="danger">Hết hạn</Badge>}
          </span>
        );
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
            onClick={() => handleOpenAssign(item)}
            title="Gán voucher cho người dùng & gửi mail"
          >
            <UserPlus size={15} />
          </button>
          <button
            type="button"
            className="action-btn action-danger"
            onClick={() => handleOpenDelete(item)}
            title="Xóa voucher"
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
          <h2 className="page-main-title">Mã Giảm Giá Voucher (Loyalty & Vouchers)</h2>
          <p className="page-description">Tạo voucher đơn lẻ hoặc phát hành chiến dịch hàng loạt theo số lượng lớn</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={loadVouchers} disabled={isLoading}>
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleOpenBulk}>
            <Layers size={16} />
            <span>Phát hành hàng loạt</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleOpenSingle}>
            <Plus size={16} />
            <span>Tạo voucher đơn</span>
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={vouchers}
        isLoading={isLoading}
        page={page}
        pageSize={10}
        totalItems={totalItems}
        totalPages={totalPages}
        onPageChange={(p) => setPage(p)}
        emptyMessage="Chưa có mã voucher nào trong hệ thống."
      />

      {/* Modal Tạo Voucher Đơn */}
      <Modal
        isOpen={isSingleModalOpen}
        onClose={() => setIsSingleModalOpen(false)}
        title="Tạo Mã Giảm Giá Đơn Lẻ"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsSingleModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleSingleSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang tạo...' : 'Tạo voucher'}
            </button>
          </>
        }
      >
        <form onSubmit={handleSingleSubmit}>
          <div className="form-group">
            <label className="form-label">Mã code voucher <span className="required-mark">*</span></label>
            <input
              type="text"
              placeholder="VD: WELCOME10"
              value={singleForm.code}
              onChange={(e) => setSingleForm({ ...singleForm, code: e.target.value.toUpperCase() })}
              required
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Loại chiết khấu</label>
              <select
                value={singleForm.discountType}
                onChange={(e) => setSingleForm({ ...singleForm, discountType: e.target.value })}
              >
                <option value="PERCENT">Phần trăm (%)</option>
                <option value="FIXED">Số tiền cố định (VND)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Giá trị giảm <span className="required-mark">*</span></label>
              <input
                type="number"
                min={1}
                value={singleForm.discountValue}
                onChange={(e) => setSingleForm({ ...singleForm, discountValue: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Số điểm cần để đổi <span className="required-mark">*</span></label>
            <input
              type="number"
              min={0}
              step={1}
              placeholder="0 nếu là quà tặng, >0 nếu đổi bằng điểm"
              value={singleForm.pointsCost}
              onChange={(e) => setSingleForm({ ...singleForm, pointsCost: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Hạn sử dụng <span className="required-mark">*</span></label>
            <input
              type="datetime-local"
              value={singleForm.expiresAt}
              onChange={(e) => setSingleForm({ ...singleForm, expiresAt: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Gán trực tiếp cho người dùng (tùy chọn)</label>
            {users.length > 0 && (
              <select
                value={users.some((u) => u.id === singleForm.ownerUserId) ? singleForm.ownerUserId : ''}
                onChange={(e) => setSingleForm({ ...singleForm, ownerUserId: e.target.value })}
                style={{ marginBottom: '8px' }}
              >
                <option value="">-- Không gán ngay (chỉ tạo trong kho voucher) --</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName || u.email} ({u.email}) — {u.id.slice(0, 8)}…
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              placeholder="Hoặc dán UID người dùng (UUID)..."
              value={singleForm.ownerUserId}
              onChange={(e) => setSingleForm({ ...singleForm, ownerUserId: e.target.value })}
            />
            <span className="form-hint">
              * Nếu chọn người dùng, hệ thống sẽ gán voucher vào ví của họ và gửi email thông báo qua SMTP.
            </span>
          </div>
        </form>
      </Modal>

      {/* Modal Gán Voucher Cho Người Dùng */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title={`Gán Voucher ${selectedVoucher?.code || ''} Cho Người Dùng`}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsAssignModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleAssignSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang gán...' : 'Gán & Gửi email'}
            </button>
          </>
        }
      >
        <form onSubmit={handleAssignSubmit}>
          <div className="form-group">
            <label className="form-label">Chọn người dùng nhận voucher <span className="required-mark">*</span></label>
            {users.length > 0 && (
              <select
                value={users.some((u) => u.id === assignUserId) ? assignUserId : ''}
                onChange={(e) => setAssignUserId(e.target.value)}
                style={{ marginBottom: '8px' }}
              >
                <option value="">-- Chọn tài khoản đang hoạt động --</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName || u.email} ({u.email}) — {u.id.slice(0, 8)}…
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              placeholder="Hoặc nhập UID người dùng (UUID)..."
              value={assignUserId}
              onChange={(e) => setAssignUserId(e.target.value)}
              required
            />
            <span className="form-hint">
              * Sau khi gán thành công, hệ thống tự động phát sự kiện qua RabbitMQ để gửi email thông báo mã ưu đãi qua SMTP.
            </span>
          </div>
        </form>
      </Modal>

      {/* Modal Phát Hành Hàng Loạt */}
      <Modal
        isOpen={isBulkModalOpen}
        onClose={() => setIsBulkModalOpen(false)}
        title="Phát Hành Voucher Hàng Loạt (Bulk Campaign)"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsBulkModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleBulkSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang gửi lệnh...' : 'Phát hành hàng loạt'}
            </button>
          </>
        }
      >
        <form onSubmit={handleBulkSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Số lượng voucher <span className="required-mark">*</span></label>
              <input
                type="number"
                min={1}
                max={1000}
                value={bulkForm.quantity}
                onChange={(e) => setBulkForm({ ...bulkForm, quantity: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Tiền tố mã (Prefix) <span className="required-mark">*</span></label>
              <input
                type="text"
                placeholder="VD: SEASON"
                value={bulkForm.prefix}
                onChange={(e) => setBulkForm({ ...bulkForm, prefix: e.target.value.toUpperCase() })}
                required
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Loại giảm giá</label>
              <select
                value={bulkForm.discountType}
                onChange={(e) => setBulkForm({ ...bulkForm, discountType: e.target.value })}
              >
                <option value="FIXED">Số tiền cố định (VND)</option>
                <option value="PERCENT">Phần trăm (%)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Giá trị</label>
              <input
                type="number"
                value={bulkForm.discountValue}
                onChange={(e) => setBulkForm({ ...bulkForm, discountValue: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Số điểm cần để đổi <span className="required-mark">*</span></label>
            <input
              type="number"
              min={0}
              step={1}
              value={bulkForm.pointsCost}
              onChange={(e) => setBulkForm({ ...bulkForm, pointsCost: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Hạn sử dụng chung</label>
            <input
              type="datetime-local"
              value={bulkForm.expiresAt}
              onChange={(e) => setBulkForm({ ...bulkForm, expiresAt: e.target.value })}
              required
            />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Xác nhận xóa voucher"
        message={`Bạn có chắc chắn muốn soft delete voucher "${selectedVoucher?.code}"?`}
        confirmText="Xác nhận xóa"
        isLoading={isSubmitting}
      />
    </div>
  );
}

