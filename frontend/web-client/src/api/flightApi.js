import axiosClient from './axiosClient';
import { MOCK_AIRPORTS, MOCK_FLIGHT_DEALS } from '../data/mockData';

export const flightApi = {
  // Lấy danh sách sân bay hoạt động
  getAirports: async () => {
    try {
      const data = await axiosClient.get('/airports?status=ACTIVE');
      return data?.items || MOCK_AIRPORTS;
    } catch (err) {
      console.warn('[FlightAPI] Dùng fallback MOCK_AIRPORTS do Gateway chưa sẵn sàng');
      return MOCK_AIRPORTS;
    }
  },

  // Tìm kiếm chuyến bay (có cache Redis 60-120s phía server)
  searchFlights: async (params) => {
    try {
      const data = await axiosClient.get('/flights/search', { params });
      return data?.items || MOCK_FLIGHT_DEALS;
    } catch (err) {
      console.warn('[FlightAPI] Dùng fallback MOCK_FLIGHT_DEALS do Gateway chưa sẵn sàng');
      return MOCK_FLIGHT_DEALS;
    }
  },

  // Tra cứu tình trạng vé qua mã PNR (dùng cho thanh tra cứu nhanh)
  getTicketByPnr: async (pnrCode) => {
    return axiosClient.get(`/tickets/pnr/${pnrCode}`);
  }
};
