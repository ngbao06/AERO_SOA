import axiosClient from './axiosClient';

export const loyaltyApi = {
  // ===================== VOUCHERS =====================
  // GET /api/v1/vouchers
  getVouchers: async (params = {}) => {
    return axiosClient.get('/vouchers', { params });
  },

  // GET /api/v1/vouchers/{voucherId}
  getVoucher: async (voucherId) => {
    return axiosClient.get(`/vouchers/${voucherId}`);
  },

  // POST /api/v1/vouchers
  createVoucher: async (data) => {
    return axiosClient.post('/vouchers', data);
  },

  // POST /api/v1/vouchers/bulk
  createBulkVouchers: async (data) => {
    return axiosClient.post('/vouchers/bulk', data);
  },

  // PATCH /api/v1/vouchers/{voucherId}/status
  updateVoucherStatus: async (voucherId, status, reason = 'Admin status update') => {
    return axiosClient.patch(`/vouchers/${voucherId}/status`, { status, reason });
  },

  // DELETE /api/v1/vouchers/{voucherId}
  deleteVoucher: async (voucherId) => {
    return axiosClient.delete(`/vouchers/${voucherId}`);
  },

  // POST /api/v1/vouchers/{voucherId}/assign
  assignVoucher: async (voucherId, userId) => {
    return axiosClient.post(`/vouchers/${voucherId}/assign`, { userId });
  },

  // ===================== TIER RULES =====================
  // GET /api/v1/tier-rules
  getTierRules: async () => {
    return axiosClient.get('/tier-rules');
  },

  // POST /api/v1/tier-rules
  createTierRule: async (data) => {
    return axiosClient.post('/tier-rules', data);
  },

  // PATCH /api/v1/tier-rules/{ruleId}
  updateTierRule: async (ruleId, data) => {
    return axiosClient.patch(`/tier-rules/${ruleId}`, data);
  },

  // PATCH /api/v1/tier-rules/{ruleId}/status
  updateTierRuleStatus: async (ruleId, status, reason = '') => {
    return axiosClient.patch(`/tier-rules/${ruleId}/status`, { status, reason });
  },

  // DELETE /api/v1/tier-rules/{ruleId}
  deleteTierRule: async (ruleId) => {
    return axiosClient.delete(`/tier-rules/${ruleId}`);
  },

  // ===================== MEMBER ADJUSTMENTS =====================
  // GET /api/v1/loyalty/users/{userId}
  getUserLoyalty: async (userId) => {
    return axiosClient.get(`/loyalty/users/${userId}`);
  },

  // POST /api/v1/loyalty/users/{userId}/adjustments
  adjustUserPoints: async (userId, data) => {
    return axiosClient.post(`/loyalty/users/${userId}/adjustments`, data);
  },
};

export default loyaltyApi;

