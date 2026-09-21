import crypto from 'crypto';
import { ApiResponse } from '../dto/response/api.response.js';
import {
  toNotificationLogResponse,
  toNotificationDetailResponse,
  toNotificationListResponse,
  toCreateCampaignResponse,
  toSendCampaignResponse
} from '../dto/response/notification.response.js';

/**
 * Controller xử lý luồng Thông báo (Notification) và Chiến dịch (Campaign)
 * Khung API tuân thủ Section 8 và Section 12.4 trong shared/docs/APIs.md
 */
export class NotificationController {
  /**
   * Lấy lịch sử thông báo của người dùng hiện tại
   * GET /api/v1/notifications (Bearer)
   */
  async getNotifications(req, res, next) {
    try {
      const { page = 1, limit = 20, pageSize, channel, status } = req.query;
      const effectiveLimit = Number(pageSize || limit);
      const requestId = req.id;

      // Mock dữ liệu khung theo schema MongoDB notification_logs
      const mockNotifications = [
        {
          _id: crypto.randomUUID(),
          user_id: req.user?.userId || crypto.randomUUID(),
          channel: channel || 'EMAIL',
          template: 'TICKET_ISSUED',
          status: status || 'SENT',
          timestamp: new Date().toISOString()
        }
      ];

      const responseData = toNotificationListResponse({
        notifications: mockNotifications,
        total: 1,
        page: Number(page),
        limit: effectiveLimit
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Notifications retrieved successfully',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Lấy chi tiết một thông báo log (Owner hoặc Admin)
   * GET /api/v1/notifications/:notificationId (Bearer, Owner/Admin)
   */
  async getNotificationById(req, res, next) {
    try {
      const { notificationId } = req.params;
      const isAdmin = req.user?.role === 'ADMIN' || (Array.isArray(req.user?.roles) && req.user.roles.includes('ADMIN'));
      const requestId = req.id;

      const mockLog = {
        _id: notificationId,
        user_id: req.user?.userId || crypto.randomUUID(),
        channel: 'EMAIL',
        template: 'TICKET_ISSUED',
        status: 'SENT',
        timestamp: new Date().toISOString(),
        provider_response: {
          messageId: 'mock-smtp-123456',
          accepted: ['passenger@example.com']
        }
      };

      // providerResponse chỉ trả về nếu người gọi có role ADMIN theo APIs.md line 2054
      const responseData = toNotificationDetailResponse(mockLog, isAdmin);

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Notification retrieved successfully',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Tạo chiến dịch thông báo mới (Admin)
   * POST /api/v1/notifications/campaigns (Admin)
   */
  async createCampaign(req, res, next) {
    try {
      const { template, scheduledAt } = req.body;
      const requestId = req.id;

      const campaignId = crypto.randomUUID();
      const responseData = toCreateCampaignResponse({
        campaignId,
        status: 'SCHEDULED',
        scheduledAt: scheduledAt || new Date().toISOString()
      });

      return ApiResponse.success(res, {
        statusCode: 201,
        message: 'Notification campaign created',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Kích hoạt gửi chiến dịch vào hàng đợi (RabbitMQ)
   * POST /api/v1/notifications/campaigns/:campaignId/send (Admin)
   */
  async sendCampaign(req, res, next) {
    try {
      const { campaignId } = req.params;
      const requestId = req.id;

      const responseData = toSendCampaignResponse({
        campaignId,
        status: 'QUEUED'
      });

      return ApiResponse.success(res, {
        statusCode: 202,
        message: 'Notification campaign queued',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }
}

export const notificationController = new NotificationController();
export default notificationController;
