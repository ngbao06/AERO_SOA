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
      return response.data.data;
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
