import { notificationService } from '../services/notification/notification.service.js';
import { ApiResponse } from '../dto/response/api.response.js';
import {
  toNotificationDetailResponse,
  toNotificationListResponse,
  toCampaignListResponse,
  toCreateCampaignResponse,
  toSendCampaignResponse
} from '../dto/response/notification.response.js';

/**
 * Controller xử lý luồng Thông báo (Notification) và Chiến dịch (Campaign)
 * Khung API tuân thủ Section 8 và Section 12.4 trong shared/docs/APIs.md
 */
export class NotificationController {
  constructor(service = notificationService) {
    this.notificationService = service;
  }

  /**
   * Lấy lịch sử thông báo của người dùng hiện tại
   * GET /api/v1/notifications (Bearer)
   */
  getNotifications = async (req, res, next) => {
    try {
      const result = await this.notificationService.getUserNotifications(
        req.user.userId,
        req.query
      );
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Notifications retrieved successfully',
        data: toNotificationListResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Lấy chi tiết một thông báo log (Owner hoặc Admin)
   * GET /api/v1/notifications/:notificationId (Bearer, Owner/Admin)
   */
  getNotificationById = async (req, res, next) => {
    try {
      const { log, isAdmin } = await this.notificationService.getNotificationDetail(
        req.params.notificationId,
        req.user
      );
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Notification retrieved successfully',
        data: toNotificationDetailResponse(log, isAdmin)
      });
    } catch (error) {
      next(error);
    }
  };

  listCampaigns = async (req, res, next) => {
    try {
      const result = await this.notificationService.listCampaigns(req.query);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Notification campaigns retrieved successfully',
        data: toCampaignListResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Tạo chiến dịch thông báo mới (Admin)
   * POST /api/v1/notifications/campaigns (Admin)
   */
  createCampaign = async (req, res, next) => {
    try {
      const result = await this.notificationService.createCampaign(req.body);
      return ApiResponse.success(res, {
        statusCode: 201,
        message: 'Notification campaign created',
        data: toCreateCampaignResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Kích hoạt gửi chiến dịch vào hàng đợi (RabbitMQ)
   * POST /api/v1/notifications/campaigns/:campaignId/send (Admin)
   */
  sendCampaign = async (req, res, next) => {
    try {
      const result = await this.notificationService.sendCampaign(req.params.campaignId);
      return ApiResponse.success(res, {
        statusCode: 202,
        message: 'Notification campaign queued',
        data: toSendCampaignResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };
}

export const notificationController = new NotificationController();
export default notificationController;
