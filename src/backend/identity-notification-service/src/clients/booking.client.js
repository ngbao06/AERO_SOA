import { env } from '../config/env.js';

export class BookingInternalClientError extends Error {
  constructor(message, { status = null, cause = null } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'BookingInternalClientError';
    this.status = status;
  }
}

export class BookingInternalClient {
  constructor({
    baseUrl = env.INTERNAL?.BOOKING_SERVICE_URL,
    internalSecret = env.INTERNAL?.SERVICE_SECRET,
    fetchImpl = globalThis.fetch,
    timeoutMs = 3000
  } = {}) {
    this.baseUrl = String(baseUrl || '').replace(/\/+$/, '');
    this.internalSecret = String(internalSecret || '').trim();
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  _headers() {
    return {
      Accept: 'application/json',
      'X-Internal-Service': 'identity-notification-service',
      'X-Internal-Secret': this.internalSecret
    };
  }

  async _getJson(path) {
    if (!this.baseUrl || !this.internalSecret || typeof this.fetchImpl !== 'function') {
      throw new BookingInternalClientError('Booking internal client is not configured');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: 'GET',
        headers: this._headers(),
        signal: controller.signal
      });
      if (response.status === 404) {
        return null;
      }
      if (!response.ok) {
        throw new BookingInternalClientError(
          `Booking internal request failed with HTTP ${response.status}`,
          { status: response.status }
        );
      }
      const body = await response.json();
      if (body?.success !== true || body.data == null) {
        throw new BookingInternalClientError('Booking internal response has an invalid envelope');
      }
      return body.data;
    } catch (error) {
      if (error instanceof BookingInternalClientError) throw error;
      const message = error?.name === 'AbortError'
        ? `Booking internal request timed out after ${this.timeoutMs}ms`
        : 'Booking internal request failed';
      throw new BookingInternalClientError(message, { cause: error });
    } finally {
      clearTimeout(timer);
    }
  }

  async getBookingOwner(bookingId) {
    if (!bookingId) return null;
    const data = await this._getJson(`/internal/v1/bookings/${encodeURIComponent(bookingId)}`);
    return data?.userId || null;
  }

  async getAffectedPassengers(flightId) {
    if (!flightId) return [];
    const data = await this._getJson(`/internal/v1/flights/${encodeURIComponent(flightId)}/affected-passengers`);
    return Array.isArray(data?.userIds) ? data.userIds.filter(Boolean) : [];
  }
}

export const bookingInternalClient = new BookingInternalClient();
export default bookingInternalClient;
