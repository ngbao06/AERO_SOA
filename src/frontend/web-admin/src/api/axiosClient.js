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
      const payload = response.data.data !== undefined ? response.data.data : response.data;
      const pagination = response.data.meta?.pagination;
      if (pagination) {
        const totalItems = Number(pagination.totalItems ?? pagination.total ?? (Array.isArray(payload) ? payload.length : 0));
        const pageSize = Number(pagination.pageSize ?? pagination.limit ?? 10);
        const totalPages = Number(pagination.totalPages ?? pagination.total_pages ?? Math.max(1, Math.ceil(totalItems / pageSize)));
        const page = Number(pagination.page ?? 1);

        if (Array.isArray(payload)) {
          payload.totalItems = totalItems;
          payload.totalPages = totalPages;
          payload.pageSize = pageSize;
          payload.page = page;
          payload.items = payload;
          payload.meta = response.data.meta;
        } else if (payload && typeof payload === 'object') {
          payload.totalItems = payload.totalItems ?? totalItems;
          payload.totalPages = payload.totalPages ?? totalPages;
          payload.pageSize = payload.pageSize ?? pageSize;
          payload.page = payload.page ?? page;
          payload.meta = response.data.meta;
        }
      }
      return payload;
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
      if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
        window.location.href = '/login';
      }
    }

    const message =
      error.response?.data?.message ||
      error.response?.data?.error?.message ||
      error.response?.data?.error?.code ||
      error.message ||
      'Đã xảy ra lỗi khi kết nối tới máy chủ.';

    return Promise.reject(new Error(message));
  }
);

export default axiosClient;

