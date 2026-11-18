import axios from 'axios';

const SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/refresh-token',
  '/auth/verify-email',
];

const generateRequestId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Math.random().toString(36).substring(2, 11)}-${Date.now()}`;
};

const clearStoredSession = () => {
  localStorage.removeItem('aero_access_token');
  localStorage.removeItem('aero_refresh_token');
  localStorage.removeItem('aero_user_profile');
  if (typeof document !== 'undefined') {
    document.cookie = 'aero_access_token=; path=/; max-age=0; SameSite=Lax';
  }
};

const shouldSkipRefresh = (url = '') =>
  SKIP_REFRESH_PATHS.some((path) => url.includes(path));

const normalizeApiError = (error) => {
  const status = error?.response?.status ?? error?.status ?? null;
  const envelope = error?.response?.data;
  const envelopeError = envelope?.error;

  const code =
    envelopeError?.code ||
    envelope?.code ||
    error?.code ||
    (status === 401 ? 'AUTHENTICATION_REQUIRED' : 'NETWORK_ERROR');

  const details = Array.isArray(envelopeError?.details)
    ? envelopeError.details
    : Array.isArray(envelope?.details)
      ? envelope.details
      : [];

  const message =
    envelope?.message ||
    envelopeError?.message ||
    (typeof envelope?.detail === 'string' ? envelope.detail : null) ||
    envelopeError?.code ||
    error?.message ||
    'Đã xảy ra lỗi kết nối với máy chủ.';

  const normalizedError = new Error(message);
  normalizedError.status = status;
  normalizedError.code = code;
  normalizedError.details = details;
  if (envelope?.requestId) {
    normalizedError.requestId = envelope.requestId;
  }
  return normalizedError;
};

// Khởi tạo axios client trỏ qua API Gateway /api/v1 theo chuẩn APIs.md
const axiosClient = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || '/api/v1',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: 15000,
});

let refreshTokenPromise = null;

const refreshAccessToken = async () => {
  if (!refreshTokenPromise) {
    const refreshToken = localStorage.getItem('aero_refresh_token');
    if (!refreshToken) {
      clearStoredSession();
      return Promise.reject(new Error('Refresh token is missing'));
    }

    const baseURL = (axiosClient.defaults.baseURL || '/api/v1').replace(/\/+$/, '');
    refreshTokenPromise = axios
      .post(
        `${baseURL}/auth/refresh`,
        { refreshToken },
        {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Request-Id': generateRequestId(),
          },
          timeout: 15000,
        }
      )
      .then((response) => {
        const body = response.data;
        const tokenData = body && body.success !== undefined ? body.data : body;
        const nextAccessToken = tokenData?.accessToken;
        const nextRefreshToken = tokenData?.refreshToken;

        if (!nextAccessToken) {
          throw new Error('Token refresh response missing accessToken');
        }

        localStorage.setItem('aero_access_token', nextAccessToken);
        if (typeof document !== 'undefined') {
          document.cookie = `aero_access_token=${encodeURIComponent(nextAccessToken)}; path=/; max-age=86400; SameSite=Lax`;
        }
        if (nextRefreshToken) {
          localStorage.setItem('aero_refresh_token', nextRefreshToken);
        }

        return nextAccessToken;
      })
      .catch((refreshError) => {
        clearStoredSession();
        throw refreshError;
      })
      .finally(() => {
        refreshTokenPromise = null;
      });
  }

  return refreshTokenPromise;
};

// Request Interceptor: đính kèm Bearer token và X-Request-Id
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('aero_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      if (typeof document !== 'undefined') {
        document.cookie = `aero_access_token=${encodeURIComponent(token)}; path=/; max-age=86400; SameSite=Lax`;
      }
    }

    if (!config.headers['X-Request-Id']) {
      config.headers['X-Request-Id'] = generateRequestId();
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: unwrap response envelope & single-flight 401 token refresh
axiosClient.interceptors.response.use(
  (response) => {
    if (response.status === 204) {
      return true;
    }
    if (response.data && response.data.success !== undefined) {
      return response.data.data;
    }
    return response.data;
  },
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !shouldSkipRefresh(originalRequest.url || '')
    ) {
      const storedRefreshToken = localStorage.getItem('aero_refresh_token');
      if (!storedRefreshToken) {
        clearStoredSession();
        return Promise.reject(normalizeApiError(error));
      }

      originalRequest._retry = true;
      try {
        const newAccessToken = await refreshAccessToken();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return axiosClient(originalRequest);
      } catch (refreshError) {
        if (refreshError?.response) {
          return Promise.reject(normalizeApiError(refreshError));
        }
        return Promise.reject(normalizeApiError(error));
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);

export default axiosClient;
