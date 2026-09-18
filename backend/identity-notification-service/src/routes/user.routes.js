import { Router } from 'express';
import { userController } from '../controllers/user.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireAdmin } from '../middlewares/rbac.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  updateProfileSchema,
  changePasswordSchema,
  changeEmailSchema,
  verifyEmailChangeSchema,
  adminUpdateRoleSchema,
  adminUpdateStatusSchema,
  userFilterQuerySchema,
  userIdParamSchema
} from '../dto/request/user.request.js';

const router = Router();

// =============================================================================
// 1. HỒ SƠ NGƯỜI DÙNG HIỆN TẠI (/api/v1/users/me)
// =============================================================================

/**
 * @route   GET /api/v1/users/me
 * @desc    Lấy thông tin profile của chính mình
 * @access  Protected (Bearer token)
 */
router.get('/me', authenticate, (req, res, next) => {
  userController.getMe(req, res, next);
});

/**
 * @route   PATCH /api/v1/users/me
 * @desc    Cập nhật thông tin profile cá nhân (chỉ cho phép fullName, phone, dateOfBirth, identityDocument)
 * @access  Protected (Bearer token)
 */
router.patch('/me', authenticate, validate(updateProfileSchema), (req, res, next) => {
  userController.updateMe(req, res, next);
});

/**
 * @route   POST /api/v1/users/me/change-password
 * @desc    Đổi mật khẩu tài khoản
 * @access  Protected (Bearer token)
 */
router.post('/me/change-password', authenticate, validate(changePasswordSchema), (req, res, next) => {
  userController.changePassword(req, res, next);
});

/**
 * @route   POST /api/v1/users/me/change-email
 * @desc    Yêu cầu đổi email và gửi OTP xác thực
 * @access  Protected (Bearer token)
 */
router.post('/me/change-email', authenticate, validate(changeEmailSchema), (req, res, next) => {
  userController.changeEmail(req, res, next);
});

/**
 * @route   POST /api/v1/users/me/verify-email-change
 * @desc    Xác thực OTP hoàn tất thay đổi email
 * @access  Protected (Bearer token)
 */
router.post('/me/verify-email-change', authenticate, validate(verifyEmailChangeSchema), (req, res, next) => {
  userController.verifyEmailChange(req, res, next);
});

// =============================================================================
// 2. QUẢN TRỊ NGƯỜI DÙNG DÀNH CHO ADMIN (/api/v1/users)
// =============================================================================

/**
 * @route   GET /api/v1/users
 * @desc    Tìm kiếm, lọc và phân trang danh sách người dùng
 * @access  Admin only
 */
router.get('/', authenticate, requireAdmin, validate(userFilterQuerySchema, 'query'), (req, res, next) => {
  userController.getUsers(req, res, next);
});

/**
 * @route   GET /api/v1/users/:userId
 * @desc    Xem chi tiết hồ sơ một người dùng theo UUID
 * @access  Admin only (hoặc internal caller)
 */
router.get('/:userId', authenticate, requireAdmin, validate(userIdParamSchema, 'params'), (req, res, next) => {
  userController.getUserById(req, res, next);
});

/**
 * @route   PATCH /api/v1/users/:userId/role
 * @desc    Phân quyền người dùng (PASSENGER hoặc GATE_AGENT)
 * @access  Admin only
 */
router.patch(
  '/:userId/role',
  authenticate,
  requireAdmin,
  validate(userIdParamSchema, 'params'),
  validate(adminUpdateRoleSchema),
  (req, res, next) => {
    userController.updateUserRole(req, res, next);
  }
);

/**
 * @route   PATCH /api/v1/users/:userId/status
 * @desc    Cập nhật trạng thái người dùng (ACTIVE, SUSPENDED, INACTIVE)
 * @access  Admin only
 */
router.patch(
  '/:userId/status',
  authenticate,
  requireAdmin,
  validate(userIdParamSchema, 'params'),
  validate(adminUpdateStatusSchema),
  (req, res, next) => {
    userController.updateUserStatus(req, res, next);
  }
);

/**
 * @route   DELETE /api/v1/users/:userId
 * @desc    Soft delete người dùng và thu hồi mọi phiên làm việc
 * @access  Admin only
 */
router.delete('/:userId', authenticate, requireAdmin, validate(userIdParamSchema, 'params'), (req, res, next) => {
  userController.deleteUser(req, res, next);
});

export default router;
