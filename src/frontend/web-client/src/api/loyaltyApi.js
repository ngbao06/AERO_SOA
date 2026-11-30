import axiosClient from './axiosClient';

export const getVouchers = async (params = {}) => {
  return axiosClient.get('/vouchers', { params });
};

export const getMyVouchers = async (params = {}) => {
  return axiosClient.get('/vouchers/me', { params });
};

export const getTierRules = async () => {
  return axiosClient.get('/tier-rules');
};

export const getMyLoyaltyProfile = async () => {
  return axiosClient.get('/loyalty/me');
};

export const getMyLoyaltyHistory = async (params = {}) => {
  return axiosClient.get('/loyalty/me/history', { params });
};

export const validateVoucher = async ({ code, bookingId, orderAmount }) => {
  const payload = {
    code,
    bookingId,
    ...(orderAmount !== undefined && orderAmount !== null && orderAmount !== ''
      ? { orderAmount: String(orderAmount) }
      : {}),
  };
  return axiosClient.post('/vouchers/validate', payload);
};

export const applyVoucher = async ({ code, bookingId }) => {
  return axiosClient.post('/vouchers/apply', { code, bookingId });
};

export const redeemVoucher = async (voucherId, points) => {
  const payload = points !== undefined && points !== null ? { points } : {};
  return axiosClient.post(`/vouchers/${voucherId}/redeem`, payload);
};

export const loyaltyApi = {
  getVouchers,
  getMyVouchers,
  getTierRules,
  getMyLoyaltyProfile,
  getMyLoyaltyHistory,
  validateVoucher,
  applyVoucher,
  redeemVoucher,
};

export default loyaltyApi;
