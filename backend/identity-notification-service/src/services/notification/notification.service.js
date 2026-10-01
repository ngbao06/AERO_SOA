import crypto from 'crypto';
import { notificationLogRepository } from '../../repositories/notificationLog.repository.js';
import { AppError } from '../../middlewares/error.middleware.js';

/**
 * NotificationService
 * Xử lý toàn bộ nghiệp vụ truy vấn Notification Logs và Quản lý Chiến dịch (Campaigns)
 * Tuân thủ Section 8 và Section 12.4 trong shared/docs/APIs.md
 */
export class NotificationService {
  constructor(repo = notificationLogRepository) {
    this.repo = repo;
  }

  /**
   * Lấy danh sách lịch sử thông báo của người dùng
   * @param {string} userId
   * @param {Object} queryOptions
   */
  async getUserNotifications(userId, { page = 1, limit = 20, pageSize, channel, status } = {}) {
    const effectiveLimit = Number(pageSize || limit);
    const result = await this.repo.findByUserId(userId, {
      page: Number(page),
      limit: effectiveLimit,
      channel,
      status
    });

    return {
      notifications: result.rows,
      total: result.count,
      page: Number(page),
      limit: effectiveLimit
    };
  }

  /**
   * Xem chi tiết một bản ghi log thông báo (Owner hoặc Admin)
   * Tuân thủ quy định redact providerResponse cho non-admin (APIs.md line 2054)
   * @param {string} notificationId
   * @param {Object} currentUser
   */
  async getNotificationDetail(notificationId, currentUser) {
    const log = await this.repo.findById(notificationId);
    if (!log) {
      throw new AppError('Notification log not found', 404, 'RESOURCE_NOT_FOUND');
    }

    const isAdmin =
      currentUser.role === 'ADMIN' ||
      (Array.isArray(currentUser.roles) && currentUser.roles.includes('ADMIN'));
    const isOwner = String(log.user_id) === String(currentUser.userId);

    if (!isAdmin && !isOwner) {
      throw new AppError(
        'Forbidden: You do not have permission to view this notification log',
        403,
        'FORBIDDEN'
      );
    }

    return {
      log,
      isAdmin
    };
  }

  /**
   * Admin: Tạo chiến dịch thông báo cá nhân hóa
   * @param {Object} campaignPayload
   */
  async createCampaign(campaignPayload) {
    const campaignId = crypto.randomUUID();
    const scheduledAt = campaignPayload.scheduledAt || new Date().toISOString();

    const campaign = await this.repo.saveCampaign({
      campaignId,
      template: campaignPayload.template,
      channels: campaignPayload.channels || [campaignPayload.channel].filter(Boolean),
      audience: campaignPayload.audience || {},
      status: 'SCHEDULED',
      scheduledAt
    });

    return {
      campaignId: campaign.campaignId,
      status: campaign.status,
      scheduledAt: campaign.scheduledAt
    };
  }

  /**
   * Admin: Kích hoạt đưa chiến dịch vào hàng đợi gửi (RabbitMQ)
   * @param {string} campaignId
   */
  async sendCampaign(campaignId) {
    const existing = await this.repo.findCampaignById(campaignId);
    if (!existing) {
      throw new AppError('Notification campaign not found', 404, 'RESOURCE_NOT_FOUND');
    }

    await this.repo.updateCampaignStatus(campaignId, 'QUEUED');

    // Đưa sự kiện vào hàng đợi RabbitMQ nếu broker khả dụng
    try {
      const { publishEvent } = await import('../../config/rabbitmq.js');
      await publishEvent('notification.campaign.send', {
        campaignId,
        template: existing.template,
        status: 'QUEUED'
      });
    } catch (err) {
      console.warn('[NotificationService] RabbitMQ publish bypassed:', err.message);
    }

    return {
      campaignId,
      status: 'QUEUED'
    };
  }
}

export const notificationService = new NotificationService();
export default notificationService;
