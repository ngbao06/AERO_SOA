import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Send, RefreshCw, Megaphone, Bell, Clock, Eye, RotateCcw } from 'lucide-react';
import notificationApi from '../api/notificationApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import { useToastStore } from '../stores/useToastStore';
import { formatDateTime, fromLocalDateTimeInputValue } from '../utils/formatters';
import './CommonPage.css';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIER_OPTIONS = ['SILVER', 'GOLD', 'DIAMOND'];

export default function CampaignsPage() {
  const [activeTab, setActiveTab] = useState('campaigns');
  const [campaigns, setCampaigns] = useState([]);
  const [isLoadingCampaigns, setIsLoadingCampaigns] = useState(true);
  const [campaignPage, setCampaignPage] = useState(1);
  const [campaignTotalPages, setCampaignTotalPages] = useState(1);
  const [campaignTotalItems, setCampaignTotalItems] = useState(0);
  const [logs, setLogs] = useState([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [manualCampaignId, setManualCampaignId] = useState('');
  const [sendingId, setSendingId] = useState(null);
  const [inspectedCampaign, setInspectedCampaign] = useState(null);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    template: 'PROMO_CAMPAIGN',
    title: '',
    body: '',
    channels: ['EMAIL'],
    roles: ['PASSENGER'],
    tiers: [],
    userIdsText: '',
    scheduledAt: '',
    sendImmediately: false,
  });

  const { showToast } = useToastStore();

  const loadCampaigns = useCallback(async () => {
    setIsLoadingCampaigns(true);
    try {
      const res = await notificationApi.getCampaigns({ page: campaignPage, limit: 10 });
      const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
      setCampaigns(items);
      setCampaignTotalPages(res?.totalPages || 1);
      setCampaignTotalItems(res?.totalItems ?? items.length);
    } catch (err) {
      setCampaigns([]);
      setCampaignTotalPages(1);
      setCampaignTotalItems(0);
      showToast(err.message || 'Không thể tải danh sách chiến dịch từ API Gateway.', 'error');
    } finally {
      setIsLoadingCampaigns(false);
    }
  }, [campaignPage, showToast]);

  const loadNotificationLogs = useCallback(async () => {
    setIsLoadingLogs(true);
    try {
      const res = await notificationApi.getNotifications({ page: 1, limit: 20 });
      const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
      setLogs(items);
    } catch (err) {
      setLogs([]);
      showToast(err.message || 'Không thể tải lịch sử gửi thông báo.', 'error');
    } finally {
      setIsLoadingLogs(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (activeTab === 'campaigns') {
      loadCampaigns();
    } else if (activeTab === 'logs') {
      loadNotificationLogs();
    }
  }, [activeTab, loadCampaigns, loadNotificationLogs]);

  const handleToggleRole = (role) => {
    setFormData((prev) => {
      const exists = prev.roles.includes(role);
      const nextRoles = exists ? prev.roles.filter((r) => r !== role) : [...prev.roles, role];
      return { ...prev, roles: nextRoles };
    });
  };

  const handleToggleTier = (tier) => {
    setFormData((prev) => {
      const exists = prev.tiers.includes(tier);
      const nextTiers = exists ? prev.tiers.filter((t) => t !== tier) : [...prev.tiers, tier];
      return { ...prev, tiers: nextTiers };
    });
  };

  const handleOpenCreate = () => {
    setFormData({
      template: 'PROMO_CAMPAIGN',
      title: '',
      body: '',
      channels: ['EMAIL'],
      roles: ['PASSENGER'],
      tiers: [],
      userIdsText: '',
      scheduledAt: '',
      sendImmediately: false,
    });
    setIsCreateModalOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();

    if (!formData.template.trim() || !formData.title.trim() || !formData.body.trim()) {
      showToast('Vui lòng nhập đầy đủ mã template, tiêu đề và nội dung chiến dịch.', 'warning');
      return;
    }

    const rawUserIds = formData.userIdsText
      .split(/[\s,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);

    const invalidUuid = rawUserIds.find((id) => !UUID_REGEX.test(id));
    if (invalidUuid) {
      showToast(`User ID không đúng định dạng UUID: ${invalidUuid}`, 'warning');
      return;
    }

    const audience = {};
    if (formData.roles.length > 0) {
      audience.roles = formData.roles;
    }
    if (formData.tiers.length > 0) {
      audience.tiers = formData.tiers;
    }
    if (rawUserIds.length > 0) {
      audience.userIds = rawUserIds;
    }

    const payload = {
      template: formData.template.trim(),
      title: formData.title.trim(),
      channels: ['EMAIL'],
      data: {
        body: formData.body.trim(),
      },
      ...(Object.keys(audience).length > 0 ? { audience } : {}),
    };

    if (formData.scheduledAt) {
      const scheduledIso = fromLocalDateTimeInputValue(formData.scheduledAt);
      if (!scheduledIso) {
        showToast('Thời điểm hẹn gửi (Scheduled At) không hợp lệ.', 'warning');
        return;
      }
      payload.scheduledAt = scheduledIso;
    }

    setIsSubmitting(true);
    try {
      const created = await notificationApi.createCampaign(payload);
      const campaignId = created?.campaignId;
      const status = created?.status || 'SCHEDULED';

      if (formData.sendImmediately && campaignId) {
        await notificationApi.sendCampaign(campaignId);
        showToast(`Đã tạo và đưa chiến dịch ${campaignId} vào hàng đợi gửi email!`, 'success');
      } else {
        showToast(`Đã tạo chiến dịch ${campaignId} ở trạng thái ${status}!`, 'success');
      }

      setIsCreateModalOpen(false);
      await loadCampaigns();
    } catch (err) {
      showToast(err.message || 'Không thể tạo chiến dịch thông báo.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendCampaign = async (campaignId, isResend = false) => {
    const trimmedId = String(campaignId || '').trim();
    if (!UUID_REGEX.test(trimmedId)) {
      showToast('Vui lòng nhập Campaign ID đúng định dạng UUID.', 'warning');
      return;
    }

    setSendingId(trimmedId);
    try {
      const res = await notificationApi.sendCampaign(trimmedId);
      const nextStatus = res?.status || 'QUEUED';
      setManualCampaignId('');
      showToast(
        isResend
          ? `Đã đưa chiến dịch ${trimmedId} vào hàng đợi gửi lại (${nextStatus})!`
          : `Chiến dịch ${trimmedId} đã được đưa vào hàng đợi gửi (${nextStatus})!`,
        'success'
      );
      await loadCampaigns();
    } catch (err) {
      showToast(err.message || 'Không thể kích hoạt gửi chiến dịch.', 'error');
    } finally {
      setSendingId(null);
    }
  };

  const getCampaignStatusMeta = (status) => {
    switch (status) {
      case 'COMPLETED':
        return { variant: 'success', label: 'COMPLETED' };
      case 'QUEUED':
        return { variant: 'info', label: 'QUEUED' };
      case 'PROCESSING':
        return { variant: 'warning', label: 'PROCESSING' };
      case 'FAILED':
        return { variant: 'danger', label: 'FAILED' };
      default:
        return { variant: 'neutral', label: status || 'SCHEDULED' };
    }
  };

  const campaignColumns = [
    {
      header: 'Chiến dịch & Template',
      render: (item) => (
        <div>
          <strong style={{ color: 'var(--navy)', fontSize: '14px' }}>{item.title || item.template}</strong>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            <code>{item.template}</code> · ID: <code>{item.campaignId}</code>
          </div>
        </div>
      ),
    },
    {
      header: 'Kênh gửi',
      render: (item) => (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {(item.channels || ['EMAIL']).map((ch) => (
            <Badge key={ch} variant="info">{ch}</Badge>
          ))}
        </div>
      ),
    },
    {
      header: 'Đối tượng nhận',
      render: (item) => {
        const roles = item.audience?.roles?.length ? `Role: ${item.audience.roles.join(', ')}` : '';
        const tiers = item.audience?.tiers?.length ? `Hạng: ${item.audience.tiers.join(', ')}` : '';
        const users = item.audience?.userIds?.length ? `${item.audience.userIds.length} User ID` : '';
        return <span style={{ fontSize: '12.5px' }}>{[roles, tiers, users].filter(Boolean).join(' · ') || 'Toàn bộ tài khoản ACTIVE'}</span>;
      },
    },
    {
      header: 'Thời gian',
      render: (item) => (
        <div style={{ fontSize: '12.5px' }}>
          <div>Tạo: {formatDateTime(item.createdAt)}</div>
          {item.scheduledAt && (
            <div style={{ color: 'var(--text-muted)' }}>
              <Clock size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              Hẹn: {formatDateTime(item.scheduledAt)}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Trạng thái',
      render: (item) => {
        const meta = getCampaignStatusMeta(item.status);
        return <Badge variant={meta.variant} withDot>{meta.label}</Badge>;
      },
    },
    {
      header: 'Thao tác',
      align: 'right',
      render: (item) => {
        const isFinished = item.status === 'COMPLETED' || item.status === 'FAILED';
        const isInQueue = item.status === 'QUEUED' || item.status === 'PROCESSING';
        const isBusy = sendingId === item.campaignId;

        if (isFinished) {
          return (
            <div className="table-actions">
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '6px 11px', fontSize: '12.5px' }}
                onClick={() => setInspectedCampaign(item)}
              >
                <Eye size={14} />
                <span>Kiểm tra chiến dịch</span>
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '6px 11px', fontSize: '12.5px' }}
                disabled={isBusy}
                onClick={() => handleSendCampaign(item.campaignId, true)}
              >
                <RotateCcw size={14} />
                <span>{isBusy ? 'Đang gửi...' : 'Gửi lại'}</span>
              </button>
            </div>
          );
        }

        return (
          <div className="table-actions">
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '6px 12px', fontSize: '12.5px' }}
              disabled={isInQueue || isBusy}
              onClick={() => handleSendCampaign(item.campaignId)}
            >
              <Send size={14} />
              <span>
                {isBusy
                  ? 'Đang gửi...'
                  : item.status === 'PROCESSING'
                    ? 'Đang xử lý...'
                    : item.status === 'QUEUED'
                      ? 'Đang trong queue'
                      : 'Gửi ngay'}
              </span>
            </button>
          </div>
        );
      },
    },
  ];

  const logColumns = [
    {
      header: 'Template',
      render: (item) => <strong style={{ color: 'var(--navy)' }}>{item.template || '—'}</strong>,
    },
    {
      header: 'Kênh',
      render: (item) => <Badge variant="info">{item.channel || 'EMAIL'}</Badge>,
    },
    {
      header: 'Trạng thái',
      render: (item) => {
        const variant = item.status === 'SENT' ? 'success' : item.status === 'FAILED' ? 'danger' : 'warning';
        return <Badge variant={variant} withDot>{item.status}</Badge>;
      },
    },
    {
      header: 'Thời điểm ghi nhận',
      render: (item) => formatDateTime(item.createdAt || item.sentAt),
    },
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-header-text">
          <h2 className="page-main-title">Chiến Dịch Thông Báo (Notification Campaigns)</h2>
          <p className="page-description">
            Khởi tạo và kích hoạt gửi chiến dịch email thông báo qua RabbitMQ từ Identity &amp; Notification Service
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={activeTab === 'logs' ? loadNotificationLogs : loadCampaigns}
            disabled={activeTab === 'logs' ? isLoadingLogs : isLoadingCampaigns}
          >
            <RefreshCw
              size={16}
              className={(activeTab === 'logs' ? isLoadingLogs : isLoadingCampaigns) ? 'animate-spin' : ''}
            />
            <span>{activeTab === 'logs' ? 'Làm mới log' : 'Làm mới'}</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleOpenCreate}>
            <Plus size={16} />
            <span>Tạo chiến dịch mới</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
        <button
          type="button"
          className={`btn ${activeTab === 'campaigns' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('campaigns')}
        >
          <Megaphone size={16} />
          <span>Quản lý chiến dịch ({campaignTotalItems})</span>
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'logs' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('logs')}
        >
          <Bell size={16} />
          <span>Lịch sử thông báo cá nhân</span>
        </button>
      </div>

      {activeTab === 'campaigns' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="filter-card" style={{ alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div className="filter-item filter-search" style={{ minWidth: '280px' }}>
              <input
                type="text"
                placeholder="Nhập Campaign UUID đã tạo để kích hoạt gửi ngay..."
                value={manualCampaignId}
                onChange={(e) => setManualCampaignId(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!manualCampaignId.trim() || sendingId === manualCampaignId.trim()}
              onClick={() => handleSendCampaign(manualCampaignId)}
            >
              <Send size={15} />
              <span>Kích hoạt gửi theo ID</span>
            </button>
          </div>

          <DataTable
            columns={campaignColumns}
            data={campaigns}
            isLoading={isLoadingCampaigns}
            page={campaignPage}
            pageSize={10}
            totalItems={campaignTotalItems}
            totalPages={campaignTotalPages}
            onPageChange={setCampaignPage}
            emptyMessage="Chưa có chiến dịch nào được lưu trên hệ thống. Bấm 'Tạo chiến dịch mới' để bắt đầu."
          />
        </div>
      )}

      {activeTab === 'logs' && (
        <DataTable
          columns={logColumns}
          data={logs}
          isLoading={isLoadingLogs}
          emptyMessage="Chưa có log thông báo nào."
        />
      )}

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Tạo Chiến Dịch Thông Báo Email"
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsCreateModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleCreateSubmit} disabled={isSubmitting}>
              <Send size={15} />
              <span>{isSubmitting ? 'Đang xử lý...' : formData.sendImmediately ? 'Tạo & Gửi ngay' : 'Tạo chiến dịch'}</span>
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit} className="campaign-modal-form">
          <div className="campaign-section-card">
            <div className="campaign-section-header">
              <span className="campaign-section-title">1. Nội dung Email</span>
              <Badge variant="info">EMAIL · SMTP / RabbitMQ</Badge>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Mã Template <span className="required-mark">*</span></label>
                <input
                  type="text"
                  placeholder="VD: PROMO_SUMMER_2026"
                  value={formData.template}
                  onChange={(e) => setFormData({ ...formData, template: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Hẹn thời gian gửi (tùy chọn)</label>
                <input
                  type="datetime-local"
                  value={formData.scheduledAt}
                  onChange={(e) => setFormData({ ...formData, scheduledAt: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Tiêu đề Email <span className="required-mark">*</span></label>
              <input
                type="text"
                placeholder="VD: Ưu đãi giảm 20% vé khứ hồi mùa hè"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Nội dung thông báo <span className="required-mark">*</span></label>
              <textarea
                rows={4}
                placeholder="Nhập nội dung email gửi đến khách hàng..."
                value={formData.body}
                onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="campaign-section-card">
            <div className="campaign-section-header">
              <span className="campaign-section-title">2. Đối tượng nhận tin (Audience)</span>
              <span className="campaign-section-subtitle">Để trống tất cả để gửi toàn bộ tài khoản ACTIVE</span>
            </div>

            <div className="form-group">
              <label className="form-label">Nhóm vai trò nhận</label>
              <div className="campaign-chip-group">
                <label className={`campaign-chip-option ${formData.roles.includes('PASSENGER') ? 'is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={formData.roles.includes('PASSENGER')}
                    onChange={() => handleToggleRole('PASSENGER')}
                  />
                  <span>PASSENGER (Hành khách)</span>
                </label>
                <label className={`campaign-chip-option ${formData.roles.includes('ADMIN') ? 'is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={formData.roles.includes('ADMIN')}
                    onChange={() => handleToggleRole('ADMIN')}
                  />
                  <span>ADMIN (Quản trị viên)</span>
                </label>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Hạng thành viên Loyalty (tùy chọn)</label>
              <div className="campaign-chip-group">
                {TIER_OPTIONS.map((tier) => (
                  <label
                    key={tier}
                    className={`campaign-chip-option ${formData.tiers.includes(tier) ? 'is-checked' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={formData.tiers.includes(tier)}
                      onChange={() => handleToggleTier(tier)}
                    />
                    <span>{tier}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Danh sách UID cụ thể (tùy chọn, phân cách bằng dấu phẩy)</label>
              <input
                type="text"
                placeholder="VD: 11111111-1111-1111-1111-111111111111"
                value={formData.userIdsText}
                onChange={(e) => setFormData({ ...formData, userIdsText: e.target.value })}
              />
            </div>
          </div>

          <label className={`campaign-toggle-banner ${formData.sendImmediately ? 'is-checked' : ''}`}>
            <input
              type="checkbox"
              checked={formData.sendImmediately}
              onChange={(e) => setFormData({ ...formData, sendImmediately: e.target.checked })}
            />
            <span className="campaign-toggle-text">
              <strong>Kích hoạt gửi ngay sau khi tạo</strong>
              <span>Tự động gọi POST /send để đưa chiến dịch vào hàng đợi RabbitMQ và gửi email qua SMTP ngay lập tức.</span>
            </span>
          </label>
        </form>
      </Modal>

      {/* Modal Kiểm Tra Chi Tiết Chiến Dịch */}
      <Modal
        isOpen={Boolean(inspectedCampaign)}
        onClose={() => setInspectedCampaign(null)}
        title="Chi Tiết & Kết Quả Chiến Dịch"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setInspectedCampaign(null)}>Đóng</button>
            {inspectedCampaign && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={sendingId === inspectedCampaign.campaignId}
                onClick={() => {
                  const id = inspectedCampaign.campaignId;
                  setInspectedCampaign(null);
                  handleSendCampaign(id, true);
                }}
              >
                <RotateCcw size={15} />
                <span>Gửi lại chiến dịch</span>
              </button>
            )}
          </>
        }
      >
        {inspectedCampaign && (
          <div className="campaign-modal-form">
            <div className="campaign-section-card">
              <div className="campaign-section-header">
                <span className="campaign-section-title">Thông tin chung</span>
                <Badge variant={getCampaignStatusMeta(inspectedCampaign.status).variant} withDot>
                  {inspectedCampaign.status}
                </Badge>
              </div>
              <div style={{ display: 'grid', gap: '8px', fontSize: '13.5px' }}>
                <div><strong>Tiêu đề:</strong> {inspectedCampaign.title || '—'}</div>
                <div><strong>Template:</strong> <code>{inspectedCampaign.template}</code></div>
                <div><strong>Campaign ID:</strong> <code>{inspectedCampaign.campaignId}</code></div>
                <div><strong>Thời gian tạo:</strong> {formatDateTime(inspectedCampaign.createdAt)}</div>
                {inspectedCampaign.data?.body && (
                  <div style={{ marginTop: '4px' }}>
                    <strong>Nội dung email:</strong>
                    <div
                      style={{
                        marginTop: '6px',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        background: '#FFFFFF',
                        border: '1px solid var(--border)',
                        whiteSpace: 'pre-wrap',
                        fontSize: '13px',
                        color: 'var(--text-main)',
                      }}
                    >
                      {inspectedCampaign.data.body}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="campaign-section-card">
              <div className="campaign-section-header">
                <span className="campaign-section-title">Kết quả gửi qua SMTP</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', textAlign: 'center' }}>
                <div style={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px' }}>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>Tổng mục tiêu</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--navy)' }}>
                    {inspectedCampaign.delivery?.target_count ?? 0}
                  </div>
                </div>
                <div style={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px' }}>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>Đã gửi thành công</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#059669' }}>
                    {inspectedCampaign.delivery?.sent_count ?? 0}
                  </div>
                </div>
                <div style={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px' }}>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>Thất bại</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#DC2626' }}>
                    {inspectedCampaign.delivery?.failed_count ?? 0}
                  </div>
                </div>
              </div>
              {inspectedCampaign.delivery?.completed_at && (
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                  Hoàn tất lúc: <strong>{formatDateTime(inspectedCampaign.delivery.completed_at)}</strong>
                </div>
              )}
              {inspectedCampaign.delivery?.error && (
                <div style={{ fontSize: '12.5px', color: '#B91C1C', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', padding: '8px 10px' }}>
                  Lỗi: {inspectedCampaign.delivery.error}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
