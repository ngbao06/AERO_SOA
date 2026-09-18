import crypto from 'crypto';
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
 * Khung API tuân thủ Section 3.5, 3.6 và Section 12.1 trong shared/docs/APIs.md
 */
export class UserController {
  /**
   * Lấy hồ sơ người dùng hiện tại
   * GET /api/v1/users/me (Bearer)
   */
  async getMe(req, res, next) {
    try {
      const user = req.user;
      const requestId = req.id;

      const profileData = toUserProfileResponse({
        id: user.userId,
        email: user.email || 'passenger@example.com',
        fullName: 'Nguyen Van A',
        phone: '+84901234567',
        dateOfBirth: '2000-01-01',
        role: user.role || 'PASSENGER',
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Profile retrieved successfully',
        data: profileData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Cập nhật hồ sơ cá nhân
   * PATCH /api/v1/users/me (Bearer)
   */
  async updateMe(req, res, next) {
    try {
      const user = req.user;
      const { fullName, phone, dateOfBirth, identityDocument } = req.body;
      const requestId = req.id;

      const updatedProfile = toUserProfileResponse({
        id: user.userId,
        email: user.email || 'passenger@example.com',
        fullName: fullName || 'Nguyen Van A',
        phone: phone || '+84901234567',
        dateOfBirth: dateOfBirth || '2000-01-01',
        identityDocument: identityDocument || 'encrypted-at-service-boundary',
        role: user.role || 'PASSENGER',
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Profile updated successfully',
        data: updatedProfile,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Đổi mật khẩu tài khoản
   * POST /api/v1/users/me/change-password (Bearer)
   */
  async changePassword(req, res, next) {
    try {
      // APIs.md quy định trả về HTTP 204 No Content
      return ApiResponse.success(res, {
        statusCode: 204
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Yêu cầu đổi địa chỉ email (gửi OTP tới email mới)
   * POST /api/v1/users/me/change-email (Bearer)
   */
  async changeEmail(req, res, next) {
    try {
      const { newEmail } = req.body;
      const requestId = req.id;

      // Làm mờ email để phản hồi: ví dụ n***@example.com
      const [namePart, domainPart] = (newEmail || 'new@example.com').split('@');
      const maskedEmail = `${namePart[0]}***@${domainPart}`;

      const responseData = toChangeEmailResponse({
        maskedEmail,
        expiresIn: 300 // Mã OTP có hiệu lực trong 5 phút
      });

      return ApiResponse.success(res, {
        statusCode: 202,
        message: 'Email verification code sent',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Xác thực OTP hoàn tất đổi email
   * POST /api/v1/users/me/verify-email-change (Bearer)
   */
  async verifyEmailChange(req, res, next) {
    try {
      const requestId = req.id;

      const responseData = toVerifyEmailChangeResponse({
        email: 'new@example.com',
        emailVerifiedAt: new Date().toISOString()
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Email changed successfully',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Danh sách người dùng có bộ lọc và phân trang dành cho Admin
   * GET /api/v1/users (Admin)
   */
  async getUsers(req, res, next) {
    try {
      const { page = 1, limit = 20, pageSize, email, role, status } = req.query;
      const effectiveLimit = Number(pageSize || limit);
      const requestId = req.id;

      // Khung dữ liệu mock mẫu khớp chuẩn response envelope
      const mockUsers = [
        {
          id: crypto.randomUUID(),
          email: email || 'passenger1@example.com',
          fullName: 'Nguyen Van A',
          phone: '+84901234567',
          dateOfBirth: '1995-05-12',
          role: role || 'PASSENGER',
          status: status || 'ACTIVE',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];

      const responseData = toUserListResponse({
        users: mockUsers,
        total: 1,
        page: Number(page),
        limit: effectiveLimit
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'Users retrieved successfully',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Lấy chi tiết thông tin một người dùng theo ID (Admin hoặc Internal Service)
   * GET /api/v1/users/:userId (Admin)
   */
  async getUserById(req, res, next) {
    try {
      const { userId } = req.params;
      const requestId = req.id;

      const userProfile = toUserProfileResponse({
        id: userId,
        email: 'passenger@example.com',
        fullName: 'Nguyen Van A',
        phone: '+84901234567',
        dateOfBirth: '2000-01-01',
        role: 'PASSENGER',
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'User retrieved successfully',
        data: userProfile,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Cập nhật phân quyền Role người dùng (PASSENGER hoặc GATE_AGENT)
   * PATCH /api/v1/users/:userId/role (Admin)
   */
  async updateUserRole(req, res, next) {
    try {
      const { userId } = req.params;
      const { role } = req.body;
      const requestId = req.id;

      const responseData = toAdminUpdateRoleResponse({
        userId,
        role,
        updatedAt: new Date().toISOString()
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'User role updated successfully',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Cập nhật trạng thái người dùng (ACTIVE, SUSPENDED, INACTIVE)
   * PATCH /api/v1/users/:userId/status (Admin)
   */
  async updateUserStatus(req, res, next) {
    try {
      const { userId } = req.params;
      const { status } = req.body;
      const requestId = req.id;

      const responseData = toAdminUpdateStatusResponse({
        userId,
        status,
        updatedAt: new Date().toISOString()
      });

      return ApiResponse.success(res, {
        statusCode: 200,
        message: 'User status updated successfully',
        data: responseData,
        requestId
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Soft delete người dùng và thu hồi toàn bộ token
   * DELETE /api/v1/users/:userId (Admin)
   */
  async deleteUser(req, res, next) {
    try {
      // APIs.md quy định trả về HTTP 204 No Content
      return ApiResponse.success(res, {
        statusCode: 204
      });
    } catch (error) {
      next(error);
    }
  }
}

export const userController = new UserController();
export default userController;
