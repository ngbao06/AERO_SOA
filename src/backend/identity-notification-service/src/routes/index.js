import { Router } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import notificationRoutes from './notification.routes.js';
import { ApiResponse } from '../dto/response/api.response.js';

const router = Router();

/**
 * Health check endpoint cho service
 * GET /health hoặc /api/v1/health
 */
router.get('/health', (req, res) => {
  return ApiResponse.success(res, {
    statusCode: 200,
    message: 'Identity & Notification Service is healthy',
    data: {
      status: 'UP',
      service: 'identity-notification-service'
    },
    requestId: req.id
  });
});

/**
 * Phân bổ các sub-routers theo domain prefix
 */
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/notifications', notificationRoutes);

export default router;
