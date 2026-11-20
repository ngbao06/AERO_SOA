import { Router } from 'express';
import { notificationController } from '../controllers/notification.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireAdmin } from '../middlewares/rbac.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  createCampaignSchema,
  sendCampaignSchema,
  notificationQuerySchema,
  campaignListQuerySchema,
  notificationIdParamSchema,
  campaignIdParamSchema
} from '../dto/request/notification.request.js';

const router = Router();

/**
 * @route   GET /api/v1/notifications
 * @desc    Lấy lịch sử thông báo của người dùng hiện tại
 * @access  Protected (Bearer token)
 */
router.get('/', authenticate, validate(notificationQuerySchema, 'query'), notificationController.getNotifications);

/**
 * @route   GET /api/v1/notifications/campaigns
 * @desc    Admin: Lấy danh sách chiến dịch có phân trang
 * @access  Admin only
 */
router.get(
  '/campaigns',
  authenticate,
  requireAdmin,
  validate(campaignListQuerySchema, 'query'),
  notificationController.listCampaigns
);

/**
 * @route   GET /api/v1/notifications/:notificationId
 * @desc    Xem chi tiết một bản ghi log thông báo
 * @access  Protected (Owner hoặc Admin)
 */
router.get(
  '/:notificationId',
  authenticate,
  validate(notificationIdParamSchema, 'params'),
  notificationController.getNotificationById
);

/**
 * @route   POST /api/v1/notifications/campaigns
 * @desc    Tạo chiến dịch gửi thông báo (Marketing/Vận hành)
 * @access  Admin only
 */
router.post(
  '/campaigns',
  authenticate,
  requireAdmin,
  validate(createCampaignSchema),
  notificationController.createCampaign
);

/**
 * @route   POST /api/v1/notifications/campaigns/:campaignId/send
 * @desc    Đưa chiến dịch thông báo vào hàng đợi gửi (RabbitMQ)
 * @access  Admin only
 */
router.post(
  '/campaigns/:campaignId/send',
  authenticate,
  requireAdmin,
  validate(campaignIdParamSchema, 'params'),
  validate(sendCampaignSchema),
  notificationController.sendCampaign
);

export default router;
