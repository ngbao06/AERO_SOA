import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { redisClient } from '../config/redis.js';
import { ApiResponse } from '../dto/response/api.response.js';
import {
  toRegisterResponse,
  toVerifyEmailResponse,
  toLoginResponse,
  toTokenRefreshResponse
} from '../dto/response/auth.response.js';

/**
 * Controller xử lý luồng Xác thực (Authentication)
 * Khung API tuân thủ Section 3 và Section 12.1 trong shared/docs/APIs.md
 */
export class AuthController {
  /**
   * Đăng ký tài khoản hành khách mới
   * POST /api/v1/auth/register (Public)
   */
  async register(req, res, next) {
    try {
      const { email, fullName, phone, dateOfBirth, identityDocument } = req.body;
      const requestId = req.id;

      // Khung API: Khởi tạo ID người dùng và trả về contract chuẩn
      // (Khi tầng Service được khởi tạo ở task sau, hàm này sẽ gọi: await authService.register(...))
      const generatedUserId = crypto.randomUUID();

      const responseData = toRegisterResponse({
        id: generatedUserId,
        email,
        fullName,
        phone,
        dateOfBirth,
        identityDocument,
        role: 'PASSENGER',
        status: 'PENDING_VERIFICATION'
      });

      return ApiResponse.success(res, {
        statusCode: 201,
        message: 'Registration successful',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Xác thực kích hoạt email
   * POST /api/v1/auth/verify-email (Public)
   */
  async verifyEmail(req, res, next) {
    try {
      const { token, email, code } = req.body;
      const requestId = req.id;

      const responseData = toVerifyEmailResponse({
        id: crypto.randomUUID(),
        status: 'ACTIVE',
        emailVerifiedAt: new Date().toISOString()
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Email verified successfully',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Đăng nhập người dùng bằng email và mật khẩu
   * POST /api/v1/auth/login (Public)
   */
  async login(req, res, next) {
    try {
      const { email } = req.body;
      const requestId = req.id;

      const mockUserId = crypto.randomUUID();
      const jti = crypto.randomUUID();

      // Sinh Access Token (15 phút) & Refresh Token (7 ngày) mẫu theo đúng chuẩn JWT cấu hình
      const accessToken = jwt.sign(
        {
          userId: mockUserId,
          email,
          role: 'PASSENGER',
          roles: ['PASSENGER'],
          jti
        },
        env.JWT.ACCESS_SECRET,
        { expiresIn: env.JWT.ACCESS_EXPIRES_IN || '15m' }
      );

      const refreshToken = jwt.sign(
        {
          userId: mockUserId,
          tokenId: crypto.randomUUID()
        },
        env.JWT.REFRESH_SECRET,
        { expiresIn: env.JWT.REFRESH_EXPIRES_IN || '7d' }
      );

      const responseData = toLoginResponse({
        user: {
          id: mockUserId,
          email,
          fullName: 'Nguyen Van A',
          role: 'PASSENGER',
          status: 'ACTIVE'
        },
        accessToken,
        refreshToken,
        expiresIn: 900,
        refreshExpiresIn: 604800
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Login successful',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Đăng nhập qua Google OAuth2
   * POST /api/v1/auth/google (Public)
   */
  async googleLogin(req, res, next) {
    try {
      const { authorizationCode, idToken } = req.body;
      const requestId = req.id;

      const mockUserId = crypto.randomUUID();
      const jti = crypto.randomUUID();

      const accessToken = jwt.sign(
        {
          userId: mockUserId,
          email: 'google.passenger@example.com',
          role: 'PASSENGER',
          roles: ['PASSENGER'],
          jti
        },
        env.JWT.ACCESS_SECRET,
        { expiresIn: env.JWT.ACCESS_EXPIRES_IN || '15m' }
      );

      const refreshToken = jwt.sign(
        {
          userId: mockUserId,
          tokenId: crypto.randomUUID()
        },
        env.JWT.REFRESH_SECRET,
        { expiresIn: env.JWT.REFRESH_EXPIRES_IN || '7d' }
      );

      const responseData = toLoginResponse({
        user: {
          id: mockUserId,
          email: 'google.passenger@example.com',
          fullName: 'Google Passenger',
          role: 'PASSENGER',
          status: 'ACTIVE'
        },
        accessToken,
        refreshToken,
        expiresIn: 900,
        refreshExpiresIn: 604800
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Google login successful',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Làm mới Access Token bằng Refresh Token
   * POST /api/v1/auth/refresh (Public)
   */
  async refreshToken(req, res, next) {
    try {
      const { refreshToken: incomingToken } = req.body;
      const requestId = req.id;

      const mockUserId = crypto.randomUUID();
      const jti = crypto.randomUUID();

      const newAccessToken = jwt.sign(
        {
          userId: mockUserId,
          email: 'passenger@example.com',
          role: 'PASSENGER',
          roles: ['PASSENGER'],
          jti
        },
        env.JWT.ACCESS_SECRET,
        { expiresIn: env.JWT.ACCESS_EXPIRES_IN || '15m' }
      );

      const newRefreshToken = jwt.sign(
        {
          userId: mockUserId,
          tokenId: crypto.randomUUID()
        },
        env.JWT.REFRESH_SECRET,
        { expiresIn: env.JWT.REFRESH_EXPIRES_IN || '7d' }
      );

      const responseData = toTokenRefreshResponse({
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresIn: 900,
        refreshExpiresIn: 604800
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Token refreshed successfully',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Đăng xuất và thu hồi token (Blacklist JTI)
   * POST /api/v1/auth/logout (Bearer)
   */
  async logout(req, res, next) {
    try {
      const user = req.user;

      // Đưa jti của token vào Redis Blacklist nếu có
      if (user?.jti) {
        try {
          // TTL 15 phút (900s) là thời gian sống tối đa của access token
          await redisClient.set(`token:blacklist:${user.jti}`, '1', 'EX', 900);
        } catch (redisErr) {
          console.warn('[AuthController] Failed to blacklist token in Redis:', redisErr.message);
        }
      }

      // APIs.md quy định trả về HTTP 204 No Content
      return ApiResponse.success(res, {
        statusCode: 204
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Endpoint nội bộ kiểm tra chữ ký token cho Nginx Gateway (auth_request /_auth_verify)
   * GET /api/v1/auth/verify (Bearer)
   */
  async verifyToken(req, res, next) {
    try {
      const user = req.user;

      // Thiết lập response header cho Nginx auth_request_set
      res.setHeader('X-User-Id', user.userId);
      res.setHeader('X-User-Roles', user.role);
      res.setHeader('X-User-Role', user.role);

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Token verified successfully',
        data: {
          userId: user.userId,
          role: user.role,
          email: user.email
        },
        requestId: req.id
      });
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
export default authController;
