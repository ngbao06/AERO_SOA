import axiosClient from './axiosClient';

export const authApi = {
  // Đăng nhập Local (Email + Mật khẩu Argon2) - POST /api/v1/auth/login
  login: async (credentials) => {
    return axiosClient.post('/auth/login', credentials);
  },

  // Đăng ký Local - POST /api/v1/auth/register
  register: async (userData) => {
    return axiosClient.post('/auth/register', userData);
  },

  // Đăng nhập Google OAuth2 - POST /api/v1/auth/google
  loginWithGoogle: async (authCode) => {
    return axiosClient.post('/auth/google', { authorizationCode: authCode });
  },

  // Bắt đầu luồng Google OAuth2 redirect - GET /api/v1/auth/google
  startGoogleOAuth: () => {
    const baseUrl = import.meta.env.VITE_API_URL || '/api/v1';
    window.location.href = `${baseUrl}/auth/google`;
  },

  // Xác thực email - POST /api/v1/auth/verify-email
  verifyEmail: async (token) => {
    return axiosClient.post('/auth/verify-email', { token });
  },

  // Làm mới token - POST /api/v1/auth/refresh
  refreshToken: async (token) => {
    return axiosClient.post('/auth/refresh', { refreshToken: token });
  },

  // Đăng xuất - POST /api/v1/auth/logout
  logout: async () => {
    const refreshToken = localStorage.getItem('aero_refresh_token');
    try {
      await axiosClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } finally {
      localStorage.removeItem('aero_access_token');
      localStorage.removeItem('aero_refresh_token');
    }
  },

  // Lấy thông tin profile người dùng hiện tại - GET /api/v1/users/me
  getMe: async () => {
    return axiosClient.get('/users/me');
  }
};

export default authApi;
