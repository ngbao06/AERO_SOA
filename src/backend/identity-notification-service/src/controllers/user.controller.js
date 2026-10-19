import { userService } from '../services/rbac/user.service.js';
import { ApiResponse } from '../dto/response/api.response.js';
import {
  toUserProfileResponse,
  toUserListResponse,
  toChangeEmailResponse,
  toVerifyEmailChangeResponse,
  toAdminUpdateRoleResponse,
  toAdminUpdateStatusResponse
} from '../dto/response/user.response.js';

/**
 * Controller xử lý luồng Hồ sơ người dùng và Quản trị User
 * Tuân thủ Section 3.5 và 3.6 trong APIs.md
 */
export class UserController {
  constructor(service = userService) {
    this.userService = service;
  }

  /**
   * Lấy hồ sơ người dùng hiện tại
   * GET /api/v1/users/me (Bearer)
   */
  getMe = async (req, res, next) => {
    try {
      const user = await this.userService.getProfile(req.user.userId);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Profile retrieved successfully',
        data: toUserProfileResponse(user)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Cập nhật hồ sơ cá nhân
   * PATCH /api/v1/users/me (Bearer)
   */
  updateMe = async (req, res, next) => {
    try {
      const updated = await this.userService.updateProfile(req.user.userId, req.body, req.user);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Profile updated successfully',
        data: toUserProfileResponse(updated)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Đổi mật khẩu tài khoản
   * POST /api/v1/users/me/change-password (Bearer)
   */
  changePassword = async (req, res, next) => {
    try {
      await this.userService.changePassword(req.user.userId, req.body, req.user);
      return ApiResponse.success(res, { statusCode: 204 });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Yêu cầu đổi địa chỉ email (gửi OTP)
   * POST /api/v1/users/me/change-email (Bearer)
   */
  changeEmail = async (req, res, next) => {
    try {
      const result = await this.userService.requestChangeEmail(req.user.userId, req.body, req.user);
      return ApiResponse.success(res, {
        statusCode: 202,
        message: 'Email verification code sent',
        data: toChangeEmailResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Xác thực OTP hoàn tất đổi email
   * POST /api/v1/users/me/verify-email-change (Bearer)
   */
  verifyEmailChange = async (req, res, next) => {
    try {
      const result = await this.userService.verifyEmailChange(req.user.userId, req.body, req.user);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Email changed successfully',
        data: toVerifyEmailChangeResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Danh sách người dùng dành cho Admin
   * GET /api/v1/users (Admin)
   */
  getUsers = async (req, res, next) => {
    try {
      const result = await this.userService.getUsers(req.query);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Users retrieved successfully',
        data: toUserListResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Xem chi tiết một người dùng theo UUID
   * GET /api/v1/users/:userId (Admin)
   */
  getUserById = async (req, res, next) => {
    try {
      const user = await this.userService.getUserById(req.params.userId);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'User retrieved successfully',
        data: toUserProfileResponse(user)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Phân quyền Role người dùng (PASSENGER hoặc GATE_AGENT)
   * PATCH /api/v1/users/:userId/role (Admin)
   */
  updateUserRole = async (req, res, next) => {
    try {
      const result = await this.userService.updateUserRole(req.params.userId, req.body, req.user);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'User role updated successfully',
        data: toAdminUpdateRoleResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Cập nhật trạng thái người dùng (ACTIVE, SUSPENDED, INACTIVE)
   * PATCH /api/v1/users/:userId/status (Admin)
   */
  updateUserStatus = async (req, res, next) => {
    try {
      const result = await this.userService.updateUserStatus(req.params.userId, req.body, req.user);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'User status updated successfully',
        data: toAdminUpdateStatusResponse(result)
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Soft delete người dùng và thu hồi toàn bộ token
   * DELETE /api/v1/users/:userId (Admin)
   */
  deleteUser = async (req, res, next) => {
    try {
      await this.userService.deleteUser(req.params.userId, req.user);
      return ApiResponse.success(res, { statusCode: 204 });
    } catch (error) {
      next(error);
    }
  };
}

export const userController = new UserController();
export default userController;
