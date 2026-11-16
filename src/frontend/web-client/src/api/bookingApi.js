import axiosClient from './axiosClient';

const createSessionUuid = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

export const getFlightSeats = async (flightId, params = {}) => {
  return axiosClient.get(`/flights/${flightId}/seats`, { params });
};

export const lockSeats = async ({ flightId, seatNumbers, sessionId }) => {
  return axiosClient.post('/seats/locks', {
    flightId,
    seatNumbers,
    sessionId: sessionId || createSessionUuid(),
  });
};

export const releaseSeatLock = async (lockId) => {
  return axiosClient.delete(`/seats/locks/${lockId}`);
};

export const initiateBooking = async ({ flightId, seatNumbers, passengers, voucherCode }) => {
  const payload = {
    flightId,
    seatNumbers,
    passengers,
    ...(voucherCode ? { voucherCode } : {}),
  };
  return axiosClient.post('/bookings/initiate', payload);
};

export const createBooking = async ({ flightId, seatLockId, passengers, voucherCode }) => {
  const payload = {
    flightId,
    seatLockId,
    passengers,
    ...(voucherCode ? { voucherCode } : {}),
  };
  return axiosClient.post('/bookings', payload);
};

export const getBookings = async (params = {}) => {
  return axiosClient.get('/bookings', { params });
};

export const getBookingById = async (bookingId) => {
  return axiosClient.get(`/bookings/${bookingId}`);
};

export const getBookingStatus = async (bookingId) => {
  return axiosClient.get(`/bookings/${bookingId}/status`);
};

export const cancelBooking = async (bookingId, reason = 'Passenger requested cancellation') => {
  return axiosClient.post(`/bookings/${bookingId}/cancel`, {
    reason: reason || 'Passenger requested cancellation',
  });
};

export const getMyTickets = async (params = {}) => {
  return axiosClient.get('/tickets', { params });
};

export const getTicketById = async (ticketId) => {
  return axiosClient.get(`/tickets/${ticketId}`);
};

export const bookingApi = {
  getFlightSeats,
  lockSeats,
  releaseSeatLock,
  initiateBooking,
  createBooking,
  getBookings,
  getBookingById,
  getBookingStatus,
  cancelBooking,
  getMyTickets,
  getTicketById,
};

export default bookingApi;
