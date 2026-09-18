/**
 * DTO Response cho User Module
 * Tuân thủ APIs.md lines 1216-1378 & 1495:
 * Tuyệt đối không trả password_hash, plaintext identity document hoặc deletedAt.
 */

/**
 * Format hồ sơ User (GET /api/v1/users/me, PATCH /api/v1/users/me, GET /api/v1/users/:userId)
 * @param {Object} user - User entity/model
 */
export const toUserProfileResponse = (user) => {
  if (!user) return null;

  return {
    id: user.id || user.userId,
    email: user.email,
    fullName: user.full_name || user.fullName,
    phone: user.phone || null,
    dateOfBirth: user.date_of_birth || user.dateOfBirth || null,
    role: user.role,
    status: user.status,
    createdAt: user.created_at || user.createdAt,
    updatedAt: user.updated_at || user.updatedAt
  };
};

/**
 * Format response sau khi yêu cầu đổi email (POST /api/v1/users/me/change-email - 202)
 * Tuân thủ APIs.md line 1283
 */
export const toChangeEmailResponse = ({ maskedEmail, expiresIn = 300 }) => {
  return {
    maskedEmail,
    expiresIn
  };
};

/**
 * Format response sau khi xác thực đổi email (POST /api/v1/users/me/verify-email-change - 200)
 * Tuân thủ APIs.md line 1310
 */
export const toVerifyEmailChangeResponse = ({ email, emailVerifiedAt }) => {
  return {
    email,
    emailVerifiedAt: emailVerifiedAt || new Date().toISOString()
  };
};

/**
 * Format response cập nhật role user (PATCH /api/v1/users/:userId/role - 200)
 * Tuân thủ APIs.md line 1347
 */
export const toAdminUpdateRoleResponse = ({ userId, role, updatedAt }) => {
  return {
    userId,
    role,
    updatedAt: updatedAt || new Date().toISOString()
  };
};

/**
 * Format response cập nhật status user (PATCH /api/v1/users/:userId/status - 200)
 */
export const toAdminUpdateStatusResponse = ({ userId, status, updatedAt }) => {
  return {
    userId,
    status,
    updatedAt: updatedAt || new Date().toISOString()
  };
};

/**
 * Format danh sách User kèm phân trang cho Admin (GET /api/v1/users)
 * @param {Object} params
 * @param {Array<Object>} params.users - Danh sách user entities
 * @param {number} params.total - Tổng số records
 * @param {number} params.page - Trang hiện tại
 * @param {number} params.limit - Số item trên một trang
 */
export const toUserListResponse = ({ users = [], total = 0, page = 1, limit = 20 }) => {
  const pageSize = Number(limit);
  return {
    users: users.map(toUserProfileResponse),
    pagination: {
      page: Number(page),
      limit: pageSize,
      total: Number(total),
      totalPages: Math.ceil(total / pageSize) || 1
    }
  };
};
