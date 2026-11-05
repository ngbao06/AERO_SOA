import axiosClient from './axiosClient';

export const flightApi = {
  // Lấy danh sách sân bay hoạt động - GET /api/v1/airports
  getAirports: async (params = {}) => {
    const data = await axiosClient.get('/airports', {
      params: { status: 'ACTIVE', pageSize: 100, ...params },
    });
    if (data && Array.isArray(data.items)) {
      return data.items;
    }
    if (Array.isArray(data)) {
      return data;
    }
    return [];
  },

  // Lấy danh sách các loại hạng ghế
  getCabinClasses: async () => {
    return [
      { value: 'ECONOMY', label: 'Phổ thông', description: 'Economy · Tiết kiệm và linh hoạt' },
      { value: 'BUSINESS', label: 'Thương gia', description: 'Business · Ưu tiên và tiện nghi' },
    ];
  },

  // Tìm kiếm chuyến bay - GET /api/v1/flights/search (Cache Redis 60-120s)
  searchFlights: async (params) => {
    const data = await axiosClient.get('/flights/search', { params });
    if (data && Array.isArray(data.items)) {
      return data.items;
    }
    if (Array.isArray(data)) {
      return data;
    }
    return [];
  },

  // Tra cứu tình trạng vé qua mã PNR - GET /api/v1/tickets/pnr/{pnrCode}
  getTicketByPnr: async (pnrCode) => {
    return axiosClient.get(`/tickets/pnr/${pnrCode}`);
  },
};

export default flightApi;
