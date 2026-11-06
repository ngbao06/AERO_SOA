import axios from 'axios';

// Khởi tạo axios client trỏ qua API Gateway /api/v1 theo chuẩn APIs.md
const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
  timeout: 10000,
});

// Request Interceptor: đính kèm Bearer token và X-Request-Id
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('aero_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // Tự sinh Request ID duy nhất để hỗ trợ truy vết hệ thống phân tán
    if (!config.headers['X-Request-Id']) {
      config.headers['X-Request-Id'] = 'req-' + Math.random().toString(36).substring(2, 11) + '-' + Date.now();
    }
    
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: unwrap chuẩn response envelope
// { success: true, message: "...", data: { ... }, error: null, ... }
axiosClient.interceptors.response.use(
  (response) => {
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
    // Chuẩn hóa message lỗi từ error envelope của AERO_SOA
    const message = 
      error.response?.data?.message || 
      error.response?.data?.error?.code || 
      error.message || 
      'Đã xảy ra lỗi kết nối với máy chủ.';
      
    return Promise.reject(new Error(message));
  }
);

export default axiosClient;
