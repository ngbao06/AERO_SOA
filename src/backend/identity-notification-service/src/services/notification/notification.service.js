import crypto from 'crypto';
import { notificationLogRepository } from '../../repositories/notificationLog.repository.js';
import { notificationCampaignRepository } from '../../repositories/notificationCampaign.repository.js';
import { publishEvent } from '../../config/rabbitmq.js';
import { AppError } from '../../middlewares/error.middleware.js';

/**
 * NotificationService
 * Xử lý toàn bộ nghiệp vụ truy vấn Notification Logs và Quản lý Chiến dịch (Campaigns)
 * Tuân thủ Section 8 và Section 12.4 trong shared/docs/APIs.md
 */
export class NotificationService {
  constructor(
    repo = notificationLogRepository,
    campaignRepo = notificationCampaignRepository,
    publisher = publishEvent
  ) {
    this.repo = repo;
    this.campaignRepository = campaignRepo;
    this.publisher = publisher;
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

  async listCampaigns({ page = 1, limit = 20, pageSize, status } = {}) {
    const effectiveLimit = Number(pageSize || limit);
    const result = await this.campaignRepository.findAll({
      page: Number(page),
      limit: effectiveLimit,
      status
    });
    return {
      campaigns: result.rows,
      total: result.count,
      page: Number(page),
      limit: effectiveLimit
    };
  }

  /**
   * Admin: Tạo chiến dịch thông báo cá nhân hóa
   * @param {Object} campaignPayload
   */
  async createCampaign(campaignPayload) {
    const campaignId = crypto.randomUUID();
    const scheduledAt = campaignPayload.scheduledAt || new Date().toISOString();

    const campaign = await this.campaignRepository.create({
      campaignId,
      template: campaignPayload.template,
      channels: campaignPayload.channels || [campaignPayload.channel].filter(Boolean),
      audience: campaignPayload.audience || {},
      status: 'SCHEDULED',
      scheduledAt,
      title: campaignPayload.title,
      data: campaignPayload.data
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
    const existing = await this.campaignRepository.findByCampaignId(campaignId);
    if (!existing) {
      throw new AppError('Notification campaign not found', 404, 'RESOURCE_NOT_FOUND');
    }

    if (['QUEUED', 'PROCESSING'].includes(existing.status)) {
      throw new AppError('Notification campaign is already queued', 409, 'RESOURCE_CONFLICT');
    }

    const isResend = ['COMPLETED', 'FAILED'].includes(existing.status);
    const runId = isResend ? crypto.randomUUID() : undefined;

    try {
      await this.publisher('notification.campaign.send', {
        eventType: 'CampaignSend',
        campaignId,
        template: existing.template,
        status: 'QUEUED',
        ...(runId ? { runId } : {})
      });
      const queued = await this.campaignRepository.markQueued(campaignId, { allowResend: isResend });
      if (!queued) {
        throw new Error('Campaign state changed before queue confirmation was persisted');
      }
    } catch (error) {
      try {
        await this.campaignRepository.recordEnqueueFailure(campaignId, error);
      } catch (persistenceError) {
        console.error('[Campaign] Failed to persist enqueue error metadata:', persistenceError.message);
      }
      throw new AppError(
        'Notification service temporarily unavailable',
        503,
        'SERVICE_UNAVAILABLE'
      );
    }

    return {
      campaignId,
      status: 'QUEUED'
    };
  }
}

export const notificationService = new NotificationService();
export default notificationService;
