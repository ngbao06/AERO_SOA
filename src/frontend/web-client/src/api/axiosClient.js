import axios from 'axios';
import { getCsrfToken, isMutation } from './csrf';

const SKIP_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/refresh-token'];
const generateRequestId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const clearSession = () => localStorage.removeItem('aero_user_profile');
const shouldSkipRefresh = (url = '') => SKIP_REFRESH_PATHS.some((path) => url.includes(path));

const normalizeApiError = (error) => {
  const status = error?.response?.status ?? null;
  const envelope = error?.response?.data;
  const normalized = new Error(
    envelope?.message || envelope?.error?.message || error?.message || 'Không thể kết nối tới máy chủ.'
  );
  normalized.status = status;
  normalized.code = envelope?.error?.code || error?.code || (status === 401 ? 'AUTHENTICATION_REQUIRED' : 'NETWORK_ERROR');
  normalized.details = envelope?.error?.details || [];
  normalized.requestId = envelope?.requestId;
  return normalized;
};

const axiosClient = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || '/api/v1',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  timeout: 15000,
  withCredentials: true,
});

let refreshPromise = null;
const refreshSession = () => {
  if (!refreshPromise) {
    const baseURL = (axiosClient.defaults.baseURL || '/api/v1').replace(/\/+$/, '');
    refreshPromise = axios.post(`${baseURL}/auth/refresh`, {}, {
      withCredentials: true,
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Request-Id': generateRequestId(),
        'X-CSRF-Token': getCsrfToken(),
      },
    }).finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
};

axiosClient.interceptors.request.use((config) => {
  config.headers['X-Request-Id'] ||= generateRequestId();
  if (isMutation(config.method)) {
    const csrf = getCsrfToken();
    if (csrf) config.headers['X-CSRF-Token'] = csrf;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response.status === 204
    ? true
    : (response.data?.success !== undefined ? response.data.data : response.data),
  async (error) => {
    const request = error?.config;
    if (error?.response?.status === 401 && request && !request._retry && !shouldSkipRefresh(request.url)) {
      request._retry = true;
      try {
        await refreshSession();
        return axiosClient(request);
      } catch (refreshError) {
        clearSession();
        return Promise.reject(normalizeApiError(refreshError));
      }
    }
    return Promise.reject(normalizeApiError(error));
  }
);

export default axiosClient;
