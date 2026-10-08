import axiosClient from './axiosClient';

export const authApi = {
  // Đăng nhập Local (Email + Mật khẩu Argon2)
  login: async (credentials) => {
    return axiosClient.post('/auth/login', credentials);
  },

  // Đăng ký Local
  register: async (userData) => {
    return axiosClient.post('/auth/register', userData);
  },

  // Đăng nhập Google OAuth2
  loginWithGoogle: async (authCode) => {
    return axiosClient.post('/auth/google', { authorizationCode: authCode });
  },

  // Đăng xuất
  logout: async () => {
    try {
      await axiosClient.post('/auth/logout');
    } finally {
      localStorage.removeItem('aero_access_token');
      localStorage.removeItem('aero_refresh_token');
    }
  },

  // Lấy thông tin user hiện tại
  getMe: async () => {
    return axiosClient.get('/users/me');
  }
};
