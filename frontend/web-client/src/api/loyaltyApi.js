import axiosClient from './axiosClient';
import { MOCK_WELCOME_VOUCHER, MOCK_LOYALTY_TIERS } from '../data/mockData';

export const loyaltyApi = {
  // Lấy danh sách voucher công khai
  getVouchers: async () => {
    try {
      const data = await axiosClient.get('/vouchers');
      return data?.items || [MOCK_WELCOME_VOUCHER];
    } catch (err) {
      return [MOCK_WELCOME_VOUCHER];
    }
  },

  // Lấy danh sách quy tắc hạng thẻ (Silver, Gold, Diamond)
  getTierRules: async () => {
    try {
      const data = await axiosClient.get('/tier-rules');
      return data?.items || MOCK_LOYALTY_TIERS;
    } catch (err) {
      return MOCK_LOYALTY_TIERS;
    }
  },

  // Lấy thông tin điểm và hạng thẻ của thành viên hiện tại
  getMyLoyaltyProfile: async () => {
    return axiosClient.get('/loyalty/me');
  }
};
