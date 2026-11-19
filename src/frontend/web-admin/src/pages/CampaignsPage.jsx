import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Send, RefreshCw, Megaphone, Bell, Clock } from 'lucide-react';
import notificationApi from '../api/notificationApi';
import DataTable from '../components/common/DataTable';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import { useToastStore } from '../stores/useToastStore';
import { formatDateTime } from '../utils/formatters';
import './CommonPage.css';

const CAMPAIGNS_STORAGE_KEY = 'aero_admin_campaigns';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const loadStoredCampaigns = () => {
  try {
    const raw = localStorage.getItem(CAMPAIGNS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveStoredCampaigns = (items) => {
  try {
    localStorage.setItem(CAMPAIGNS_STORAGE_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
};

export default function CampaignsPage() {
  const [activeTab, setActiveTab] = useState('campaigns');
  const [campaigns, setCampaigns] = useState(() => loadStoredCampaigns());
  const [logs, setLogs] = useState([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [manualCampaignId, setManualCampaignId] = useState('');
  const [sendingId, setSendingId] = useState(null);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    template: 'PROMO_CAMPAIGN',
    title: '',
    body: '',
    channels: ['EMAIL'],
    roles: ['PASSENGER'],
    userIdsText: '',
    scheduledAt: '',
    sendImmediately: false,
  });

  const { showToast } = useToastStore();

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
    if (activeTab === 'logs') {
      loadNotificationLogs();
    }
  }, [activeTab, loadNotificationLogs]);

  const updateCampaigns = (updater) => {
    setCampaigns((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveStoredCampaigns(next);
      return next;
    });
  };

  const handleToggleRole = (role) => {
    setFormData((prev) => {
      const exists = prev.roles.includes(role);
      const nextRoles = exists ? prev.roles.filter((r) => r !== role) : [...prev.roles, role];
      return { ...prev, roles: nextRoles };
    });
  };

  const handleOpenCreate = () => {
    setFormData({
      template: 'PROMO_CAMPAIGN',
      title: '',
      body: '',
      channels: ['EMAIL'],
      roles: ['PASSENGER'],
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
      const parsedDate = new Date(formData.scheduledAt);
      if (Number.isNaN(parsedDate.getTime())) {
        showToast('Thời điểm hẹn gửi (Scheduled At) không hợp lệ.', 'warning');
        return;
      }
      payload.scheduledAt = parsedDate.toISOString();
    }

    setIsSubmitting(true);
    try {
      const created = await notificationApi.createCampaign(payload);
      const campaignId = created?.campaignId;
      let status = created?.status || 'SCHEDULED';

      if (formData.sendImmediately && campaignId) {
        const sent = await notificationApi.sendCampaign(campaignId);
        status = sent?.status || 'QUEUED';
        showToast(`Đã tạo và đưa chiến dịch ${campaignId} vào hàng đợi gửi email!`, 'success');
      } else {
        showToast(`Đã tạo chiến dịch ${campaignId} ở trạng thái ${status}!`, 'success');
      }

      const record = {
        campaignId,
        template: payload.template,
        title: payload.title,
        body: payload.data.body,
        channels: payload.channels,
        audience: payload.audience || { roles: ['Tất cả người dùng ACTIVE'] },
        scheduledAt: created?.scheduledAt || payload.scheduledAt || null,
        status,
        createdAt: new Date().toISOString(),
      };

      updateCampaigns((prev) => [record, ...prev.filter((item) => item.campaignId !== campaignId)]);
      setIsCreateModalOpen(false);
    } catch (err) {
      showToast(err.message || 'Không thể tạo chiến dịch thông báo.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendCampaign = async (campaignId) => {
    const trimmedId = String(campaignId || '').trim();
    if (!UUID_REGEX.test(trimmedId)) {
      showToast('Vui lòng nhập Campaign ID đúng định dạng UUID.', 'warning');
      return;
    }

    setSendingId(trimmedId);
    try {
      const res = await notificationApi.sendCampaign(trimmedId);
      const nextStatus = res?.status || 'QUEUED';
      updateCampaigns((prev) => {
        const exists = prev.some((item) => item.campaignId === trimmedId);
        if (exists) {
          return prev.map((item) =>
            item.campaignId === trimmedId
              ? { ...item, status: nextStatus, sentTriggeredAt: new Date().toISOString() }
              : item
          );
        }
        return [
          {
            campaignId: trimmedId,
            template: 'EXTERNAL_CAMPAIGN',
            title: 'Kích hoạt gửi theo Campaign ID',
            channels: ['EMAIL'],
            audience: {},
            status: nextStatus,
            createdAt: new Date().toISOString(),
            sentTriggeredAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
      setManualCampaignId('');
      showToast(`Chiến dịch ${trimmedId} đã được đưa vào hàng đợi gửi (${nextStatus})!`, 'success');
    } catch (err) {
      showToast(err.message || 'Không thể kích hoạt gửi chiến dịch.', 'error');
    } finally {
      setSendingId(null);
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
        const users = item.audience?.userIds?.length ? `${item.audience.userIds.length} User ID` : '';
        return <span style={{ fontSize: '12.5px' }}>{[roles, users].filter(Boolean).join(' · ') || 'Toàn bộ tài khoản ACTIVE'}</span>;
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
        const variant =
          item.status === 'QUEUED' || item.status === 'COMPLETED'
            ? 'success'
            : item.status === 'FAILED'
            ? 'danger'
            : 'warning';
        return <Badge variant={variant} withDot>{item.status}</Badge>;
      },
    },
    {
      header: 'Thao tác',
      align: 'right',
      render: (item) => (
        <div className="table-actions">
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '6px 12px', fontSize: '12.5px' }}
            disabled={item.status === 'QUEUED' || sendingId === item.campaignId}
            onClick={() => handleSendCampaign(item.campaignId)}
          >
            <Send size={14} />
            <span>{sendingId === item.campaignId ? 'Đang gửi...' : item.status === 'QUEUED' ? 'Đã đưa vào queue' : 'Gửi ngay'}</span>
          </button>
        </div>
      ),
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
          {activeTab === 'logs' && (
            <button type="button" className="btn btn-secondary" onClick={loadNotificationLogs} disabled={isLoadingLogs}>
              <RefreshCw size={16} className={isLoadingLogs ? 'animate-spin' : ''} />
              <span>Làm mới log</span>
            </button>
          )}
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
          <span>Quản lý chiến dịch ({campaigns.length})</span>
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
            isLoading={false}
            emptyMessage="Chưa có chiến dịch nào được tạo từ phiên quản trị này. Bấm 'Tạo chiến dịch mới' để bắt đầu."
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
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setIsCreateModalOpen(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" onClick={handleCreateSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Đang xử lý...' : formData.sendImmediately ? 'Tạo & Gửi ngay' : 'Tạo chiến dịch'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit}>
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
              <label className="form-label">Kênh gửi</label>
              <input type="text" value="EMAIL (SMTP / RabbitMQ)" disabled />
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
              style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', fontFamily: 'inherit', fontSize: '13.5px' }}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Nhóm vai trò nhận (Audience Roles)</label>
            <div style={{ display: 'flex', gap: '16px', paddingTop: '4px' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={formData.roles.includes('PASSENGER')}
                  onChange={() => handleToggleRole('PASSENGER')}
                />
                <span>PASSENGER (Hành khách)</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', cursor: 'pointer' }}>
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
            <label className="form-label">Danh sách User ID cụ thể (tùy chọn, phân cách bởi dấu phẩy)</label>
            <input
              type="text"
              placeholder="VD: 11111111-1111-1111-1111-111111111111"
              value={formData.userIdsText}
              onChange={(e) => setFormData({ ...formData, userIdsText: e.target.value })}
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

          <div className="form-group">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={formData.sendImmediately}
                onChange={(e) => setFormData({ ...formData, sendImmediately: e.target.checked })}
              />
              <span>Kích hoạt gửi ngay (POST /send) sau khi tạo thành công</span>
            </label>
          </div>

          <span className="form-hint">
            * Hiện hệ thống hỗ trợ gửi chiến dịch qua kênh EMAIL tới đối tượng lọc theo role hoặc userIds.
          </span>
        </form>
      </Modal>
    </div>
  );
}
