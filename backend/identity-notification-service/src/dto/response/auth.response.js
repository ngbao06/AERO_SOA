/**
 * DTO Response cho Module Auth
 * Đảm bảo che chắn tuyệt đối password_hash và các dữ liệu nhạy cảm theo APIs.md line 1495
 */

/**
 * Format response sau khi đăng ký thành công
 * @param {Object} user - User entity từ DB
 */
export const toRegisterResponse = (user) => {
  return {
    userId: user.id,
    email: user.email,
    fullName: user.full_name || user.fullName,
    role: user.role,
    status: user.status,
    createdAt: user.created_at || user.createdAt
  };
};

/**
 * Format response sau khi đăng nhập thành công
 * @param {Object} params
 * @param {Object} params.user
 * @param {string} params.accessToken
 * @param {string} params.refreshToken
 * @param {number} [params.expiresIn=900]
 */
export const toLoginResponse = ({ user, accessToken, refreshToken, expiresIn = 900 }) => {
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn, // 15 phút = 900s
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name || user.fullName,
      role: user.role,
      status: user.status
    }
  };
};

/**
 * Format response sau khi refresh token thành công
 * @param {Object} params
 * @param {string} params.accessToken
 * @param {string} params.refreshToken
 * @param {number} [params.expiresIn=900]
 */
export const toTokenRefreshResponse = ({ accessToken, refreshToken, expiresIn = 900 }) => {
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn
  };
};

/**
 * Format response sau khi xác thực email thành công
 */
export const toVerifyEmailResponse = () => {
  return {
    verified: true
  };
};
