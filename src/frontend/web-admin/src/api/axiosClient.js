import axios from 'axios';

// Khởi tạo axios client trỏ qua API Gateway /api/v1 theo chuẩn APIs.md
const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
  timeout: 15000,
});

// Request Interceptor: đính kèm Bearer token và X-Request-Id
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('aero_admin_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      if (typeof document !== 'undefined') {
        document.cookie = `aero_access_token=${encodeURIComponent(token)}; path=/; max-age=86400; SameSite=Lax`;
        document.cookie = `aero_admin_token=${encodeURIComponent(token)}; path=/; max-age=86400; SameSite=Lax`;
      }
    }

    if (!config.headers['X-Request-Id']) {
      config.headers['X-Request-Id'] = 'adm-' + Math.random().toString(36).substring(2, 11) + '-' + Date.now();
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: unwrap chuẩn response envelope của AERO_SOA
axiosClient.interceptors.response.use(
  (response) => {
    // 204 No Content
    if (response.status === 204) {
      return true;
    }
    if (response.data && response.data.success !== undefined) {
      return response.data.data !== undefined ? response.data.data : response.data;
    }
    return response.data;
  },
  (error) => {
    // Nếu token hết hạn hoặc không có quyền Admin (ngoại trừ request đăng nhập)
    const isAuthLogin = error.config?.url?.includes('/auth/login');
    if (error.response?.status === 401 && !isAuthLogin) {
      localStorage.removeItem('aero_admin_token');
      localStorage.removeItem('aero_admin_refresh_token');
      localStorage.removeItem('aero_admin_user');
      if (typeof document !== 'undefined') {
        document.cookie = 'aero_access_token=; path=/; max-age=0; SameSite=Lax';
        document.cookie = 'aero_admin_token=; path=/; max-age=0; SameSite=Lax';
      }
      const basePath = (import.meta.env.BASE_URL || '/admin/').replace(/\/+$/, '');
      const currentPath = window.location.pathname;
      if (
        currentPath !== '/login' &&
        currentPath !== '/' &&
        currentPath !== `${basePath}/login` &&
        currentPath !== basePath &&
        currentPath !== `${basePath}/`
      ) {
        window.location.href = `${basePath}/login`;
      }
    }

    const message =
      error.response?.data?.message ||
      error.response?.data?.error?.code ||
      error.message ||
      'Đã xảy ra lỗi khi kết nối tới máy chủ.';

    return Promise.reject(new Error(message));
  }
);

export default axiosClient;

