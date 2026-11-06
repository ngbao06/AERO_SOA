import React, { useState, useEffect, useCallback } from 'react';
import { Plus, RefreshCw, Layers, Trash2, Power } from 'lucide-react';
import loyaltyApi from '../api/loyaltyApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import './CommonPage.css';

export default function VouchersPage() {
  const [vouchers, setVouchers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Modals state
  const [isSingleModalOpen, setIsSingleModalOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedVoucher, setSelectedVoucher] = useState(null);

  const [singleForm, setSingleForm] = useState({
    code: '',
    discountType: 'PERCENT',
    discountValue: '10',
    ownerUserId: '',
    expiresAt: '',
  });

  const [bulkForm, setBulkForm] = useState({
    quantity: 50,
    prefix: 'AERO',
    discountType: 'FIXED',
    discountValue: '100000',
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

  const handleOpenSingle = () => {
    const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 16);
    setSingleForm({
      code: '',
      discountType: 'PERCENT',
      discountValue: '10',
      ownerUserId: '',
      expiresAt: nextMonth,
    });
    setIsSingleModalOpen(true);
  };

  const handleOpenBulk = () => {
    const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 16);
    setBulkForm({
      quantity: 50,
      prefix: 'SEASON',
      discountType: 'FIXED',
      discountValue: '100000',
      expiresAt: nextMonth,
    });
    setIsBulkModalOpen(true);
  };

  const handleToggleStatus = async (voucher) => {
    const newStatus = voucher.status === 'AVAILABLE' ? 'CANCELLED' : 'AVAILABLE';
    try {
      await loyaltyApi.updateVoucherStatus(voucher.id, newStatus, 'Admin status update');
      showToast(`Đã chuyển voucher ${voucher.code} sang ${newStatus}!`, 'success');
      loadVouchers();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật trạng thái voucher.', 'error');
    }
  };

  const handleOpenDelete = (voucher) => {
    setSelectedVoucher(voucher);
    setIsDeleteModalOpen(true);
  };

  const handleSingleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await loyaltyApi.createVoucher({
        code: singleForm.code.toUpperCase(),
        discountType: singleForm.discountType,
        discountValue: singleForm.discountValue,
        ownerUserId: singleForm.ownerUserId || null,
        expiresAt: new Date(singleForm.expiresAt).toISOString(),
      });
      showToast('Đã phát hành voucher thành công!', 'success');
      setIsSingleModalOpen(false);
      loadVouchers();
    } catch (err) {
      showToast(err.message || 'Không thể phát hành voucher.', 'error');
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
        expiresAt: new Date(bulkForm.expiresAt).toISOString(),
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
      accessor: 'code',
      render: (item) => <strong style={{ color: 'var(--primary-dark)', fontSize: '15px' }}>{item.code}</strong>,
    },
    {
      header: 'Loại & Mức giảm',
      accessor: 'discountValue',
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
      header: 'Hạn sử dụng',
      accessor: 'expiresAt',
      render: (item) => formatDateTime(item.expiresAt),
    },
    {
      header: 'Trạng thái',
      accessor: 'status',
      render: (item) => {
        const variant = item.status === 'AVAILABLE' ? 'success' : item.status === 'USED' ? 'info' : 'danger';
        const label = item.status === 'AVAILABLE' ? 'Khả dụng' : item.status === 'USED' ? 'Đã sử dụng' : 'Đã hủy';
        return <Badge variant={variant} withDot>{label}</Badge>;
      },
    },
    {
      header: 'Thao tác',
      align: 'right',
      sortable: false,
      render: (item) => (
        <div className="table-actions">
          {item.status !== 'USED' && (
            <button
              type="button"
              className="action-btn"
              onClick={() => handleToggleStatus(item)}
              title={item.status === 'AVAILABLE' ? 'Hủy hiệu lực voucher' : 'Kích hoạt lại'}
            >
              <Power size={15} color={item.status === 'AVAILABLE' ? 'var(--warning)' : 'var(--success)'} />
            </button>
          )}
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
            <label className="form-label">Gán riêng cho User ID (Tùy chọn)</label>
            <input
              type="text"
              placeholder="Để trống nếu là voucher công khai"
              value={singleForm.ownerUserId}
              onChange={(e) => setSingleForm({ ...singleForm, ownerUserId: e.target.value })}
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

