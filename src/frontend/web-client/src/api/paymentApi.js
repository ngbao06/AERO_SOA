import axiosClient from './axiosClient';

const generateIdempotencyKey = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `pay-${crypto.randomUUID()}`;
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
};

export const createPayment = async ({ bookingId, method }, idempotencyKey) => {
  const key = idempotencyKey ? String(idempotencyKey) : generateIdempotencyKey();
  return axiosClient.post(
    '/payments/create-url',
    { bookingId, method },
    {
      headers: {
        'Idempotency-Key': key,
      },
    }
  );
};

export const getPaymentStatus = async (paymentId) => {
  return axiosClient.get(`/payments/${paymentId}`);
};

export const getBookingPayment = async (bookingId) => {
  return axiosClient.get(`/bookings/${bookingId}/payment`);
};

export const cancelPayment = async (paymentId, reason) => {
  return axiosClient.post(
    `/payments/${paymentId}/cancel`,
    reason ? { reason } : {}
  );
};

export const refundPayment = async (paymentId, { reason, amount } = {}) => {
  const payload = {
    reason,
    ...(amount !== undefined && amount !== null && amount !== '' ? { amount: String(amount) } : {}),
  };
  return axiosClient.post(`/payments/${paymentId}/refund`, payload);
};

export const paymentApi = {
  createPayment,
  getPaymentStatus,
  getBookingPayment,
  cancelPayment,
  refundPayment,
};

export default paymentApi;
