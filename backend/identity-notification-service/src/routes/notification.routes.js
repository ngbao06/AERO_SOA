import { Router } from 'express';
import { notificationController } from '../controllers/notification.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireAdmin } from '../middlewares/rbac.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  createCampaignSchema,
  sendCampaignSchema,
  notificationQuerySchema,
  notificationIdParamSchema,
  campaignIdParamSchema
} from '../dto/request/notification.request.js';

const router = Router();

/**
 * @route   GET /api/v1/notifications
 * @desc    Lấy lịch sử thông báo của người dùng hiện tại
 * @access  Protected (Bearer token)
 */
router.get('/', authenticate, validate(notificationQuerySchema, 'query'), (req, res, next) => {
  notificationController.getNotifications(req, res, next);
});

/**
 * @route   GET /api/v1/notifications/:notificationId
 * @desc    Xem chi tiết một bản ghi log thông báo
 * @access  Protected (Owner hoặc Admin)
 */
router.get('/:notificationId', authenticate, validate(notificationIdParamSchema, 'params'), (req, res, next) => {
  notificationController.getNotificationById(req, res, next);
});

/**
 * @route   POST /api/v1/notifications/campaigns
 * @desc    Tạo chiến dịch gửi thông báo (Marketing/Vận hành)
 * @access  Admin only
 */
router.post('/campaigns', authenticate, requireAdmin, validate(createCampaignSchema), (req, res, next) => {
  notificationController.createCampaign(req, res, next);
});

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
  (req, res, next) => {
    notificationController.sendCampaign(req, res, next);
  }
);

export default router;
