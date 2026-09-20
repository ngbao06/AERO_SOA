import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  registerSchema,
  verifyEmailSchema,
  loginSchema,
  googleLoginSchema,
  refreshTokenSchema,
  logoutSchema
} from '../dto/request/auth.request.js';

const router = Router();

/**
 * @route   POST /api/v1/auth/register
 * @desc    Đăng ký tài khoản hành khách mới
 * @access  Public
 */
router.post('/register', validate(registerSchema), (req, res, next) => {
  authController.register(req, res, next);
});

/**
 * @route   POST /api/v1/auth/verify-email
 * @desc    Xác thực kích hoạt email
 * @access  Public
 */
router.post('/verify-email', validate(verifyEmailSchema), (req, res, next) => {
  authController.verifyEmail(req, res, next);
});

/**
 * @route   POST /api/v1/auth/login
 * @desc    Đăng nhập truyền thống bằng email & password
 * @access  Public
 */
router.post('/login', validate(loginSchema), (req, res, next) => {
  authController.login(req, res, next);
});

/**
 * @route   POST /api/v1/auth/google
 * @desc    Đăng nhập / Đăng ký qua Google OAuth2
 * @access  Public
 */
router.post('/google', validate(googleLoginSchema), (req, res, next) => {
  authController.googleLogin(req, res, next);
});

/**
 * @route   POST /api/v1/auth/refresh
 * @desc    Làm mới cặp token
 * @access  Public
 */
router.post('/refresh', validate(refreshTokenSchema), (req, res, next) => {
  authController.refreshToken(req, res, next);
});

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Đăng xuất và đưa JTI vào blacklist
 * @access  Protected (Bearer token)
 */
router.post('/logout', authenticate, validate(logoutSchema), (req, res, next) => {
  authController.logout(req, res, next);
});

/**
 * @route   GET /api/v1/auth/verify
 * @desc    Sub-request nội bộ cho Nginx API Gateway kiểm tra JWT trước khi proxy downstream
 * @access  Protected (Bearer token)
 */
router.get('/verify', authenticate, (req, res, next) => {
  authController.verifyToken(req, res, next);
});

export default router;
