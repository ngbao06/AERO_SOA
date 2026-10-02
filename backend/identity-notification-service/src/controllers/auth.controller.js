import { authService } from '../services/auth/auth.service.js';
import { ApiResponse } from '../dto/response/api.response.js';
import {
  toRegisterResponse,
  toVerifyEmailResponse,
  toLoginResponse,
  toTokenRefreshResponse
} from '../dto/response/auth.response.js';

const getClientMeta = (req) => ({
  ip: req.ip || req.connection?.remoteAddress,
  userAgent: req.headers['user-agent']
});

/**
 * Controller xử lý luồng Xác thực (Authentication)
 * Tuân thủ Section 4.1 trong AI_RULES.md
 */
export class AuthController {
  constructor(service = authService) {
    this.authService = service;
  }

  register = async (req, res, next) => {
    try {
      const result = await this.authService.register(req.body);
      return ApiResponse.success(res, {
        statusCode: 201,
        message: 'Registration successful',
        data: toRegisterResponse(result.user)
      });
    } catch (error) {
      next(error);
    }
  };

  verifyEmail = async (req, res, next) => {
    try {
      const result = await this.authService.verifyEmail(req.body);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Email verified successfully',
        data: toVerifyEmailResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  login = async (req, res, next) => {
    try {
      const result = await this.authService.login(req.body, getClientMeta(req));
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Login successful',
        data: toLoginResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  googleLogin = async (req, res, next) => {
    try {
      const result = await this.authService.googleLogin(req.body, getClientMeta(req));
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Google login successful',
        data: toLoginResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  refreshToken = async (req, res, next) => {
    try {
      const result = await this.authService.refreshToken(req.body.refreshToken, getClientMeta(req));
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Token refreshed successfully',
        data: toTokenRefreshResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  logout = async (req, res, next) => {
    try {
      await this.authService.logout(req.user, req.body?.refreshToken);
      return ApiResponse.success(res, { statusCode: 204 });
    } catch (error) {
      next(error);
    }
  };

  verifyToken = async (req, res, next) => {
    try {
      const verified = await this.authService.verifyToken(req.user);
      res.setHeader('X-User-Id', verified.userId);
      res.setHeader('X-User-Roles', verified.role);
      res.setHeader('X-User-Role', verified.role);

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Token verified successfully',
        data: verified
      });
    } catch (error) {
      next(error);
    }
  };
}

export const authController = new AuthController();
export default authController;
