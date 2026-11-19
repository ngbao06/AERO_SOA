import axios from 'axios';

const SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/refresh',
  '/auth/refresh-token',
  '/auth/logout',
];

const generateRequestId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `adm-${Math.random().toString(36).substring(2, 11)}-${Date.now()}`;
};

const syncAdminCookies = (token) => {
  if (typeof document === 'undefined') return;
  if (token) {
    document.cookie = `aero_access_token=${encodeURIComponent(token)}; path=/; max-age=86400; SameSite=Lax`;
    document.cookie = `aero_admin_token=${encodeURIComponent(token)}; path=/; max-age=86400; SameSite=Lax`;
  } else {
    document.cookie = 'aero_access_token=; path=/; max-age=0; SameSite=Lax';
    document.cookie = 'aero_admin_token=; path=/; max-age=0; SameSite=Lax';
  }
};

const clearAdminSessionAndRedirect = () => {
  localStorage.removeItem('aero_admin_token');
  localStorage.removeItem('aero_admin_refresh_token');
  localStorage.removeItem('aero_admin_user');
  syncAdminCookies(null);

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
};

const shouldSkipRefresh = (url = '') =>
  SKIP_REFRESH_PATHS.some((path) => url.includes(path));

const normalizeApiError = (error) => {
  const status = error?.response?.status ?? error?.status ?? null;
  const envelope = error?.response?.data;
  const envelopeError = envelope?.error;

  const message =
    envelope?.message ||
    envelopeError?.message ||
    (typeof envelope?.detail === 'string' ? envelope.detail : null) ||
    envelopeError?.code ||
    error?.message ||
    'Đã xảy ra lỗi khi kết nối tới máy chủ.';

  const normalizedError = new Error(message);
  normalizedError.status = status;
  normalizedError.code = envelopeError?.code || envelope?.code || error?.code || null;
  if (error?.response) {
    normalizedError.response = error.response;
  }
  return normalizedError;
};

// Khởi tạo axios client trỏ qua API Gateway /api/v1 theo chuẩn APIs.md
const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: 15000,
});

let refreshTokenPromise = null;

const refreshAdminAccessToken = async () => {
  if (!refreshTokenPromise) {
    const refreshToken = localStorage.getItem('aero_admin_refresh_token');
    if (!refreshToken) {
      clearAdminSessionAndRedirect();
      return Promise.reject(new Error('Admin refresh token is missing'));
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

        localStorage.setItem('aero_admin_token', nextAccessToken);
        syncAdminCookies(nextAccessToken);
        if (nextRefreshToken) {
          localStorage.setItem('aero_admin_refresh_token', nextRefreshToken);
        }

        return nextAccessToken;
      })
      .catch((refreshError) => {
        clearAdminSessionAndRedirect();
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
    const token = localStorage.getItem('aero_admin_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      syncAdminCookies(token);
    }

    if (!config.headers['X-Request-Id']) {
      config.headers['X-Request-Id'] = generateRequestId();
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: unwrap chuẩn response envelope của AERO_SOA & single-flight 401 refresh
axiosClient.interceptors.response.use(
  (response) => {
    if (response.status === 204) {
      return true;
    }
    if (response.data && response.data.success !== undefined) {
      return response.data.data !== undefined ? response.data.data : response.data;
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
      const storedRefreshToken = localStorage.getItem('aero_admin_refresh_token');
      if (!storedRefreshToken) {
        clearAdminSessionAndRedirect();
        return Promise.reject(normalizeApiError(error));
      }

      originalRequest._retry = true;
      try {
        const newAccessToken = await refreshAdminAccessToken();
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

    if (status === 401 && !shouldSkipRefresh(originalRequest?.url || '')) {
      clearAdminSessionAndRedirect();
    }

    return Promise.reject(normalizeApiError(error));
  }
);

export default axiosClient;
