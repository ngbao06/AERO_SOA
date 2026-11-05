import axiosClient from './axiosClient';

export const bookingApi = {
  // Lấy sơ đồ ghế và tình trạng ghế thực tế từ Booking/Flight service: GET /api/v1/flights/{flightId}/seats
  getFlightSeats: async (flightId) => {
    return axiosClient.get(`/flights/${flightId}/seats`);
  },

  // Khóa ghế phân tán qua Redis lock 5 phút (300s): POST /api/v1/seats/locks
  lockSeats: async (flightId, seatNumbers) => {
    return axiosClient.post('/seats/locks', {
      flightId,
      seatNumbers: Array.isArray(seatNumbers) ? seatNumbers : [seatNumbers],
    });
  },

  // Giải phóng ghế đã khóa: DELETE /api/v1/seats/locks/{lockId}
  releaseSeatLock: async (lockId) => {
    return axiosClient.delete(`/seats/locks/${lockId}`);
  },

  // Tạo đơn đặt vé mới (PENDING_PAYMENT): POST /api/v1/bookings
  createBooking: async (payload) => {
    return axiosClient.post('/bookings', payload);
  },

  // Xem chi tiết đơn đặt vé: GET /api/v1/bookings/{bookingId}
  getBooking: async (bookingId) => {
    return axiosClient.get(`/bookings/${bookingId}`);
  },

  // Lấy danh sách booking của người dùng hiện tại: GET /api/v1/bookings
  getMyBookings: async (params = {}) => {
    return axiosClient.get('/bookings', { params });
  },

  // Hủy đơn đặt vé: POST /api/v1/bookings/{bookingId}/cancel
  cancelBooking: async (bookingId, reason = 'Passenger cancellation') => {
    return axiosClient.post(`/bookings/${bookingId}/cancel`, { reason });
  },

  // Khởi tạo phiên thanh toán (VNPay / MoMo): POST /api/v1/payments
  createPayment: async (payload, idempotencyKey) => {
    const key =
      idempotencyKey ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `idemp-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`);
    const headers = { 'Idempotency-Key': key };
    return axiosClient.post('/payments', payload, { headers });
  },

  // Mock checkout hoàn tất thanh toán (Sprint 3 test flow): POST /api/v1/payments/mock-checkout
  mockCheckout: async (paymentId, status = 'COMPLETED') => {
    return axiosClient.post('/payments/mock-checkout', {
      paymentId,
      status,
    });
  },
};

export default bookingApi;
