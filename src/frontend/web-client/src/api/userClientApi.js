import axiosClient from './axiosClient';

const ALLOWED_PROFILE_FIELDS = ['fullName', 'phone', 'dateOfBirth', 'identityDocument'];

const sanitizeProfilePayload = (payload = {}) => {
  const sanitized = {};
  ALLOWED_PROFILE_FIELDS.forEach((field) => {
    if (payload[field] !== undefined) {
      sanitized[field] = payload[field];
    }
  });
  return sanitized;
};

export const getMe = async () => {
  return axiosClient.get('/users/me');
};

export const updateProfile = async (payload) => {
  return axiosClient.patch('/users/me', sanitizeProfilePayload(payload));
};

export const changePassword = async (payload) => {
  return axiosClient.post('/users/me/change-password', payload);
};

export const requestChangeEmail = async (payload) => {
  return axiosClient.post('/users/me/change-email', payload);
};

export const verifyEmailChange = async (payload) => {
  const body = typeof payload === 'string' ? { otp: payload } : payload;
  return axiosClient.post('/users/me/verify-email-change', body);
};

export const getNotifications = async (params = {}) => {
  return axiosClient.get('/notifications', { params });
};

export const getNotificationById = async (notificationId) => {
  return axiosClient.get(`/notifications/${notificationId}`);
};

export const userClientApi = {
  getMe,
  updateProfile,
  changePassword,
  requestChangeEmail,
  verifyEmailChange,
  getNotifications,
  getNotificationById,
};

export default userClientApi;
