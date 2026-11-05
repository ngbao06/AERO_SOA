import axiosClient from './axiosClient';

export const loyaltyApi = {
  // Lấy danh sách voucher công khai
  getVouchers: async () => {
    const data = await axiosClient.get('/vouchers');
    return Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  },

  // Lấy danh sách quy tắc hạng thẻ (Silver, Gold, Diamond)
  getTierRules: async () => {
    const data = await axiosClient.get('/tier-rules');
    return Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  },

  // Lấy thông tin điểm và hạng thẻ của thành viên hiện tại
  getMyLoyaltyProfile: async () => {
    return axiosClient.get('/loyalty/me');
  },
};

export default loyaltyApi;
