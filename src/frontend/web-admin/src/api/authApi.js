import axiosClient from './axiosClient';

export const authApi = {
  // Đăng nhập Local (Email + Password) - POST /api/v1/auth/login
  login: async (credentials) => {
    return axiosClient.post('/auth/login', credentials);
  },

  // Lấy thông tin user hiện tại - GET /api/v1/users/me
  getMe: async () => {
    return axiosClient.get('/users/me');
  },

  // Refresh token - POST /api/v1/auth/refresh
  refreshToken: async (token) => {
    return axiosClient.post('/auth/refresh', { refreshToken: token });
  },

  // Đăng xuất - POST /api/v1/auth/logout
  logout: async () => {
    const refreshToken = localStorage.getItem('aero_admin_refresh_token');
    try {
      await axiosClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } finally {
      localStorage.removeItem('aero_admin_token');
      localStorage.removeItem('aero_admin_refresh_token');
      localStorage.removeItem('aero_admin_user');
    }
  },
};

export default authApi;

