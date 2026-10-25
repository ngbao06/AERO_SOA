/**
 * DTO Response cho Module Auth
 * Tuân thủ APIs.md line 224-320 và 1191-1208
 * Đảm bảo che chắn tuyệt đối password_hash và dữ liệu nhạy cảm
 */

/**
 * Format response sau khi đăng ký thành công (POST /api/v1/auth/register - 201)
 * Tuân thủ APIs.md line 227
 * @param {Object} user - User entity/model
 */
export const toRegisterResponse = (user) => {
  return {
    userId: user.id || user.userId,
    email: user.email,
    status: user.status || 'PENDING_VERIFICATION'
  };
};

/**
 * Format response sau khi xác thực email thành công (POST /api/v1/auth/verify-email - 200)
 * Tuân thủ APIs.md line 256
 * @param {Object} user
 */
export const toVerifyEmailResponse = (user = {}) => {
  return {
    userId: user.id || user.userId || null,
    status: user.status || 'ACTIVE',
    emailVerifiedAt: user.email_verified_at || user.emailVerifiedAt || new Date().toISOString()
  };
};

/**
 * Format response sau khi đăng nhập thành công (POST /api/v1/auth/login, POST /api/v1/auth/google - 200)
 * Tuân thủ APIs.md line 286
 * @param {Object} params
 */
export const toLoginResponse = ({
  user,
  accessToken,
  refreshToken,
  expiresIn = 900,
  refreshExpiresIn = 604800
}) => {
  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn,
    refreshToken,
    refreshExpiresIn,
    userProfile: {
      id: user.id || user.userId,
      email: user.email,
      fullName: user.full_name || user.fullName,
      role: user.role,
      status: user.status
    }
  };
};

/**
 * Format response sau khi refresh token thành công (POST /api/v1/auth/refresh - 200)
 * Tuân thủ APIs.md line 1194
 * @param {Object} params
 */
export const toTokenRefreshResponse = ({
  accessToken,
  refreshToken,
  expiresIn = 900,
  refreshExpiresIn = 604800
}) => {
  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn,
    refreshToken,
    refreshExpiresIn
  };
};
