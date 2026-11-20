import axios from 'axios';
import { getCsrfToken, isUnsafeMethod } from './csrf';

const SKIP_REFRESH_PATHS = ['/auth/login', '/auth/refresh', '/auth/logout'];
const generateRequestId = () => crypto?.randomUUID?.() || `adm-${Date.now()}`;
const shouldSkipRefresh = (url = '') => SKIP_REFRESH_PATHS.some((path) => url.includes(path));

const clearSession = () => {
  localStorage.removeItem('aero_admin_user');
  const basePath = (import.meta.env.BASE_URL || '/admin/').replace(/\/+$/, '');
  const publicPaths = ['/login', '/', `${basePath}/login`, basePath, `${basePath}/`];
  if (!publicPaths.includes(window.location.pathname)) window.location.href = `${basePath}/login`;
};

const normalizeError = (error) => {
  const body = error?.response?.data;
  const normalized = new Error(
    body?.message || body?.error?.message || body?.error?.code || error?.message || 'Không thể kết nối tới máy chủ.'
  );
  normalized.status = error?.response?.status ?? null;
  normalized.code = body?.error?.code || body?.code || error?.code || null;
  normalized.response = error?.response;
  return normalized;
};

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  timeout: 15000,
  withCredentials: true,
});

let refreshPromise = null;
const refreshSession = () => {
  if (!refreshPromise) {
    const csrfToken = getCsrfToken();
    refreshPromise = axios.post(
      `${(axiosClient.defaults.baseURL || '/api/v1').replace(/\/+$/, '')}/auth/refresh`,
      {},
      {
        withCredentials: true,
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json', Accept: 'application/json',
          'X-Request-Id': generateRequestId(),
          ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
        },
      }
    ).catch((error) => {
      clearSession();
      throw error;
    }).finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
};

axiosClient.interceptors.request.use((config) => {
  if (!config.headers['X-Request-Id']) config.headers['X-Request-Id'] = generateRequestId();
  if (isUnsafeMethod(config.method)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) config.headers['X-CSRF-Token'] = csrfToken;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => {
    if (response.status === 204) return true;
    if (response.data && response.data.success !== undefined) {
      return response.data.data !== undefined ? response.data.data : response.data;
    }
    return response.data;
  },
  async (error) => {
    const request = error?.config;
    if (error?.response?.status === 401 && request && !request._retry && !shouldSkipRefresh(request.url || '')) {
      request._retry = true;
      try {
        await refreshSession();
        return axiosClient(request);
      } catch (refreshError) {
        return Promise.reject(normalizeError(refreshError));
      }
    }
    if (error?.response?.status === 401 && !shouldSkipRefresh(request?.url || '')) clearSession();
    return Promise.reject(normalizeError(error));
  }
);

export default axiosClient;
