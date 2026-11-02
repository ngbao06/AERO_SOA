import axiosClient from './axiosClient';

export const bookingApi = {
  // GET /api/v1/bookings
  getBookings: async (params = {}) => {
    return axiosClient.get('/bookings', { params });
  },

  // GET /api/v1/bookings/{bookingId}
  getBooking: async (bookingId) => {
    return axiosClient.get(`/bookings/${bookingId}`);
  },

  // GET /api/v1/bookings/{bookingId}/status
  getBookingStatus: async (bookingId) => {
    return axiosClient.get(`/bookings/${bookingId}/status`);
  },

  // POST /api/v1/bookings/{bookingId}/cancel
  cancelBooking: async (bookingId, reason = 'Admin cancellation') => {
    return axiosClient.post(`/bookings/${bookingId}/cancel`, { reason });
  },

  // GET /api/v1/bookings/{bookingId}/payment
  getBookingPayment: async (bookingId) => {
    return axiosClient.get(`/bookings/${bookingId}/payment`);
  },

  // GET /api/v1/payments/{paymentId}
  getPayment: async (paymentId) => {
    return axiosClient.get(`/payments/${paymentId}`);
  },

  // POST /api/v1/payments/{paymentId}/refund
  refundPayment: async (paymentId, reason, amount) => {
    return axiosClient.post(`/payments/${paymentId}/refund`, { reason, amount });
  },
};

export default bookingApi;

