import { env } from '../config/env.js';

export class LoyaltyInternalClientError extends Error {
  constructor(message, { status = null, cause = null } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'LoyaltyInternalClientError';
    this.status = status;
  }
}

export class LoyaltyInternalClient {
  constructor({
    baseUrl = env.INTERNAL?.LOYALTY_SERVICE_URL,
    internalSecret = env.INTERNAL?.SERVICE_SECRET,
    fetchImpl = globalThis.fetch,
    timeoutMs = 3000
  } = {}) {
    this.baseUrl = String(baseUrl || '').replace(/\/+$/, '');
    this.internalSecret = String(internalSecret || '').trim();
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async getUserIdsByTiers(tiers = []) {
    const cleanTiers = [...new Set((tiers || []).map((t) => String(t).trim().toUpperCase()).filter(Boolean))];
    if (!cleanTiers.length) return [];
    if (!this.baseUrl || !this.internalSecret || typeof this.fetchImpl !== 'function') {
      throw new LoyaltyInternalClientError('Loyalty internal client is not configured');
    }

    const params = new URLSearchParams();
    for (const tier of cleanTiers) {
      params.append('tiers', tier);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}/api/v1/loyalty/internal/members/by-tiers?${params.toString()}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Internal-Service': 'identity-notification-service',
          'X-Internal-Secret': this.internalSecret
        },
        signal: controller.signal
      });
      if (!response.ok) {
        throw new LoyaltyInternalClientError(
          `Loyalty internal request failed with HTTP ${response.status}`,
          { status: response.status }
        );
      }
      const body = await response.json();
      if (body?.success !== true || !Array.isArray(body?.data?.userIds)) {
        throw new LoyaltyInternalClientError('Loyalty internal response has an invalid envelope');
      }
      return body.data.userIds.filter(Boolean);
    } catch (error) {
      if (error instanceof LoyaltyInternalClientError) throw error;
      const message = error?.name === 'AbortError'
        ? `Loyalty internal request timed out after ${this.timeoutMs}ms`
        : 'Loyalty internal request failed';
      throw new LoyaltyInternalClientError(message, { cause: error });
    } finally {
      clearTimeout(timer);
    }
  }
}

export const loyaltyInternalClient = new LoyaltyInternalClient();
export default loyaltyInternalClient;
