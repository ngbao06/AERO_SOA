import axiosClient from './axiosClient';
import { MOCK_AIRPORTS, MOCK_FLIGHT_DEALS } from '../data/mockData';

export const flightApi = {
  // Lấy danh sách sân bay hoạt động - GET /api/v1/airports
  getAirports: async (params = {}) => {
    try {
      const data = await axiosClient.get('/airports', {
        params: { status: 'ACTIVE', pageSize: 100, ...params }
      });
      if (data && Array.isArray(data.items)) {
        return data.items;
      }
      if (Array.isArray(data)) {
        return data;
      }
      return MOCK_AIRPORTS;
    } catch (err) {
      console.warn('[FlightAPI] API /airports hiện yêu cầu quyền Admin hoặc Gateway chưa mở public route, dùng fallback danh sách sân bay:', err.message);
      return MOCK_AIRPORTS;
    }
  },

  // Lấy danh sách các loại hạng ghế
  // Lưu ý: Backend thiết kế Domain-Driven Design quy định CabinClass là enum ('ECONOMY' | 'BUSINESS')
  // chưa có API REST riêng trong APIs.md. Hàm này cung cấp dữ liệu sẵn sàng tích hợp khi backend mở rộng.
  getCabinClasses: async () => {
    return [
      { value: 'ECONOMY', label: 'Phổ thông', description: 'Economy · Tiết kiệm và linh hoạt' },
      { value: 'BUSINESS', label: 'Thương gia', description: 'Business · Ưu tiên và tiện nghi' },
    ];
  },

  // Tìm kiếm chuyến bay - GET /api/v1/flights/search (Cache Redis 60-120s)
  searchFlights: async (params) => {
    try {
      const data = await axiosClient.get('/flights/search', { params });
      return data?.items || MOCK_FLIGHT_DEALS;
    } catch (err) {
      console.warn('[FlightAPI] Dùng fallback MOCK_FLIGHT_DEALS do API tìm kiếm chuyến bay chưa có dữ liệu:', err.message);
      return MOCK_FLIGHT_DEALS;
    }
  },

  // Tra cứu tình trạng vé qua mã PNR - GET /api/v1/tickets/pnr/{pnrCode}
  getTicketByPnr: async (pnrCode) => {
    return axiosClient.get(`/tickets/pnr/${pnrCode}`);
  }
};

export default flightApi;
