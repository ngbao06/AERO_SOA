import axiosClient from './axiosClient';

const CABIN_CLASSES = [
  { value: 'ECONOMY', label: 'Phổ thông', description: 'Economy · Tiết kiệm và linh hoạt' },
  { value: 'BUSINESS', label: 'Thương gia', description: 'Business · Ưu tiên và tiện nghi' },
];

export const getAirports = async (params = {}) => {
  const data = await axiosClient.get('/airports', {
    params: { status: 'ACTIVE', pageSize: 100, ...params },
  });
  if (Array.isArray(data)) {
    return data;
  }
  return data?.items || [];
};

export const getCabinClasses = async () => CABIN_CLASSES;

export const searchFlights = async (params = {}) => {
  return axiosClient.get('/flights/search', { params });
};

export const getFlightById = async (flightId) => {
  return axiosClient.get(`/flights/${flightId}`);
};

export const getFlightSeats = async (flightId, params = {}) => {
  return axiosClient.get(`/flights/${flightId}/seats`, { params });
};

export const getTicketByPnr = async (pnrCode) => {
  return axiosClient.get(`/tickets/pnr/${encodeURIComponent(pnrCode)}`);
};

export const flightApi = {
  getAirports,
  getCabinClasses,
  searchFlights,
  getFlightById,
  getFlightSeats,
  getTicketByPnr,
};

export default flightApi;
