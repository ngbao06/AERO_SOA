import React, { useState, useEffect, useCallback } from 'react';
import { Plus, RefreshCw, Award, Edit, Trash2, Sliders, Power } from 'lucide-react';
import loyaltyApi from '../api/loyaltyApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import ConfirmModal from '../components/common/ConfirmModal';
import { useToastStore } from '../stores/useToastStore';
import './CommonPage.css';

export default function TierRulesPage() {
  const [tierRules, setTierRules] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modals state
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedRule, setSelectedRule] = useState(null);

  const [ruleForm, setRuleForm] = useState({
    tier: 'GOLD',
    minimumPoints: 10000,
    minimumFlightMiles: 5000,
  });

  const [statusForm, setStatusForm] = useState({
    status: 'INACTIVE',
    reason: '',
  });

  const [adjustForm, setAdjustForm] = useState({
    userId: '',
    type: 'EARN',
    points: 500,
    reason: 'MANUAL_CORRECTION',
    referenceId: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToastStore();

  const loadRules = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await loyaltyApi.getTierRules();
      const items = res && Array.isArray(res.items) ? res.items : Array.isArray(res) ? res : [];
      setTierRules(items);
    } catch (err) {
      setTierRules([]);
      showToast(err.message || 'Không thể tải danh sách quy tắc hạng từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const handleOpenCreate = () => {
    setSelectedRule(null);
    setRuleForm({
      tier: 'GOLD',
      minimumPoints: 10000,
      minimumFlightMiles: 5000,
    });
    setIsRuleModalOpen(true);
  };

  const handleOpenEdit = (rule) => {
    setSelectedRule(rule);
    setRuleForm({
      tier: rule.tier,
      minimumPoints: rule.minimumPoints,
      minimumFlightMiles: rule.minimumFlightMiles,
    });
    setIsRuleModalOpen(true);
  };

  const handleOpenStatus = (rule) => {
    setSelectedRule(rule);
    setStatusForm({
      status: rule.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      reason: '',
    });
    setIsStatusModalOpen(true);
  };

  const handleOpenDelete = (rule) => {
    setSelectedRule(rule);
    setIsDeleteModalOpen(true);
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!statusForm.reason.trim()) {
      showToast('Vui lòng nhập lý do thay đổi trạng thái quy tắc hạng.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      await loyaltyApi.updateTierRuleStatus(
        selectedRule.id,
        statusForm.status,
        statusForm.reason.trim()
      );
      showToast(`Đã chuyển quy tắc hạng ${selectedRule.tier} sang trạng thái ${statusForm.status}!`, 'success');
      setIsStatusModalOpen(false);
      loadRules();
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật trạng thái quy tắc hạng.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRuleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (selectedRule) {
        await loyaltyApi.updateTierRule(selectedRule.id, {
          minimumPoints: Number(ruleForm.minimumPoints),
          minimumFlightMiles: Number(ruleForm.minimumFlightMiles),
        });
        showToast('Đã cập nhật ngưỡng thăng hạng thành công!', 'success');
      } else {
        await loyaltyApi.createTierRule({
          tier: ruleForm.tier,
          minimumPoints: Number(ruleForm.minimumPoints),
          minimumFlightMiles: Number(ruleForm.minimumFlightMiles),
        });
        showToast('Đã tạo quy tắc hạng mới!', 'success');
      }
      setIsRuleModalOpen(false);
      loadRules();
    } catch (err) {
      showToast(err.message || 'Không thể lưu quy tắc hạng thành viên.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustForm.userId) {
      showToast('Vui lòng nhập User ID cần điều chỉnh.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        type: adjustForm.type,
        points: Number(adjustForm.points),
        reason: adjustForm.reason,
      };
      if (adjustForm.referenceId && adjustForm.referenceId.trim()) {
        payload.referenceId = adjustForm.referenceId.trim();
      }
      await loyaltyApi.adjustUserPoints(adjustForm.userId.trim(), payload);
      showToast('Đã ghi nhận điều chỉnh điểm Loyalty vào Ledger thành công!', 'success');
      setIsAdjustModalOpen(false);
    } catch (err) {
      showToast(err.message || 'Không thể điều chỉnh điểm Loyalty cho người dùng.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setIsSubmitting(true);
    try {
      await loyaltyApi.deleteTierRule(selectedRule.id);
      showToast('Đã soft delete quy tắc hạng.', 'success');
      setIsDeleteModalOpen(false);
      loadRules();
    } catch (err) {
      showToast(err.message || 'Không thể xóa quy tắc hạng thành viên.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      header: 'Hạng thành viên (Tier)',
      render: (item) => {
        const isDiamond = item.tier === 'DIAMOND';
        const isGold = item.tier === 'GOLD';
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Award size={18} color={isDiamond ? 'var(--diamond)' : isGold ? 'var(--gold)' : 'var(--silver)'} />
            <strong style={{ fontSize: '15px' }}>{item.tier}</strong>
          </div>
        );
      },
    },
    {
      header: 'Điểm tối thiểu tích lũy',
      render: (item) => <span><strong>{item.minimumPoints.toLocaleString('vi-VN')}</strong> điểm</span>,
    },
    {
      header: 'Dặm bay tối thiểu (Miles)',
      render: (item) => <span><strong>{item.minimumFlightMiles.toLocaleString('vi-VN')}</strong> dặm</span>,
    },
    {
      header: 'Trạng thái',
      render: (item) => (
        <Badge variant={item.status === 'ACTIVE' ? 'success' : 'neutral'} withDot>
          {item.status === 'ACTIVE' ? 'Đang áp dụng' : 'Vô hiệu hóa'}
        </Badge>
      ),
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
            title="Sửa ngưỡng thăng hạng"
          >
            <Edit size={15} />
          </button>
          <button
            type="button"
            className="action-btn action-primary"
            onClick={() => handleOpenStatus(item)}
            title={item.status === 'ACTIVE' ? 'Vô hiệu hóa quy tắc hạng' : 'Kích hoạt quy tắc hạng'}
          >
            <Power size={15} />
          </button>
          <button
            type="button"
            className="action-btn action-danger"
            onClick={() => handleOpenDelete(item)}
            title="Xóa quy tắc"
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
          <h2 className="page-main-title">Quy Tắc Thăng Hạng & Điểm Thưởng (Loyalty Rules)</h2>
          <p className="page-description">Cấu hình ngưỡng điểm/dặm bay cho Silver, Gold, Diamond và can thiệp điều chỉnh điểm</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={loadRules} disabled={isLoading}>
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setIsAdjustModalOpen(true)}
            style={{ color: 'var(--accent)', borderColor: 'rgba(255, 94, 31, 0.3)' }}
          >
            <Sliders size={16} />
            <span>Điều chỉnh điểm User</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleOpenCreate}>
            <Plus size={16} />
            <span>Thêm quy tắc hạng</span>
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={tierRules}
        isLoading={isLoading}
        emptyMessage="Chưa có quy tắc hạng nào được thiết lập."
      />

      {/* Modal Tạo / Sửa Quy Tắc Hạng */}
      <Modal
        isOpen={isRuleModalOpen}
        onClose={() => setIsRuleModalOpen(false)}
        title={selectedRule ? `Chỉnh sửa ngưỡng hạng ${selectedRule.tier}` : 'Thêm Quy Tắc Hạng Thành Viên'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsRuleModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleRuleSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang lưu...' : 'Lưu quy tắc'}
            </button>
          </>
        }
      >
        <form onSubmit={handleRuleSubmit}>
          {!selectedRule && (
            <div className="form-group">
              <label className="form-label">Cấp độ hạng (Tier)</label>
              <select
                value={ruleForm.tier}
                onChange={(e) => setRuleForm({ ...ruleForm, tier: e.target.value })}
              >
                <option value="SILVER">SILVER (Bạc)</option>
                <option value="GOLD">GOLD (Vàng)</option>
                <option value="DIAMOND">DIAMOND (Kim cương)</option>
              </select>
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Điểm thưởng tối thiểu (Minimum Points) <span className="required-mark">*</span></label>
            <input
              type="number"
              min={0}
              value={ruleForm.minimumPoints}
              onChange={(e) => setRuleForm({ ...ruleForm, minimumPoints: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Dặm bay tối thiểu (Minimum Flight Miles) <span className="required-mark">*</span></label>
            <input
              type="number"
              min={0}
              value={ruleForm.minimumFlightMiles}
              onChange={(e) => setRuleForm({ ...ruleForm, minimumFlightMiles: e.target.value })}
              required
            />
          </div>
        </form>
      </Modal>

      {/* Modal Can Thiệp Điều Chỉnh Điểm Loyalty User */}
      <Modal
        isOpen={isAdjustModalOpen}
        onClose={() => setIsAdjustModalOpen(false)}
        title="Can Thiệp Điều Chỉnh Điểm Khách Hàng (Loyalty Ledger Adjustment)"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsAdjustModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleAdjustSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang xử lý...' : 'Xác nhận điều chỉnh'}
            </button>
          </>
        }
      >
        <form onSubmit={handleAdjustSubmit}>
          <div className="form-group">
            <label className="form-label">Mã định danh User ID <span className="required-mark">*</span></label>
            <input
              type="text"
              placeholder="VD: u-101 hoặc UUID"
              value={adjustForm.userId}
              onChange={(e) => setAdjustForm({ ...adjustForm, userId: e.target.value })}
              required
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Loại điều chỉnh</label>
              <select
                value={adjustForm.type}
                onChange={(e) => setAdjustForm({ ...adjustForm, type: e.target.value })}
              >
                <option value="EARN">Cộng điểm (EARN)</option>
                <option value="REDEEM">Trừ điểm (REDEEM)</option>
                <option value="REFUND">Hoàn điểm (REFUND)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Số điểm thao tác <span className="required-mark">*</span></label>
              <input
                type="number"
                min={1}
                value={adjustForm.points}
                onChange={(e) => setAdjustForm({ ...adjustForm, points: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Mã tham chiếu (Reference ID — tùy chọn)</label>
            <input
              type="text"
              placeholder="VD: Booking ID hoặc mã giao dịch hoàn tiền"
              value={adjustForm.referenceId}
              onChange={(e) => setAdjustForm({ ...adjustForm, referenceId: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Lý do điều chỉnh (Audit Reason) <span className="required-mark">*</span></label>
            <input
              type="text"
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
              required
            />
          </div>
          <span className="form-hint">
            * Theo quy tắc nghiệp vụ FR-LOY-07: Số dư điểm không được phép âm trong bất kỳ trường hợp nào.
          </span>
        </form>
      </Modal>

      {/* Modal Bật / Tắt Trạng Thái Quy Tắc Hạng */}
      <Modal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        title={`Thay đổi trạng thái quy tắc hạng ${selectedRule?.tier || ''}`}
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
            <label className="form-label">Trạng thái áp dụng</label>
            <select
              value={statusForm.status}
              onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
            >
              <option value="ACTIVE">Đang áp dụng (ACTIVE)</option>
              <option value="INACTIVE">Vô hiệu hóa (INACTIVE)</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Lý do thay đổi <span className="required-mark">*</span></label>
            <input
              type="text"
              placeholder="VD: Tạm ngưng chương trình nâng hạng quý 4"
              value={statusForm.reason}
              onChange={(e) => setStatusForm({ ...statusForm, reason: e.target.value })}
              required
            />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Xác nhận xóa quy tắc"
        message={`Bạn có chắc chắn muốn xóa quy tắc thăng hạng "${selectedRule?.tier}"?`}
        confirmText="Xác nhận xóa"
        isLoading={isSubmitting}
      />
    </div>
  );
}

