import crypto from 'crypto';
import { authService } from '../../src/services/auth/auth.service.js';
import { tokenService } from '../../src/services/auth/token.service.js';
import { userService } from '../../src/services/rbac/user.service.js';
import { notificationService } from '../../src/services/notification/notification.service.js';

const clone = (value) => (value == null ? value : structuredClone(value));

export class FakeUserRepository {
  constructor() {
    this.records = new Map();
  }

  clear() { this.records.clear(); }

  async findByEmail(email) {
    const normalized = email?.trim().toLowerCase();
    return clone([...this.records.values()].find((u) => u.email === normalized && !u.deleted_at) || null);
  }

  async findById(id) {
    const user = this.records.get(id);
    return user && !user.deleted_at ? clone(user) : null;
  }

  async findByGoogleId(googleId) {
    return clone([...this.records.values()].find((u) => u.google_id === googleId && !u.deleted_at) || null);
  }

  async create(data) {
    const now = new Date().toISOString();
    const record = {
      id: data.id || crypto.randomUUID(),
      role: 'PASSENGER',
      status: 'PENDING_VERIFICATION',
      created_at: now,
      updated_at: now,
      deleted_at: null,
      ...clone(data),
      email: data.email?.trim().toLowerCase()
    };
    this.records.set(record.id, record);
    return clone(record);
  }

  async update(id, data) {
    const current = this.records.get(id);
    if (!current || current.deleted_at) return null;
    const updated = { ...current, ...clone(data), updated_at: new Date().toISOString() };
    this.records.set(id, updated);
    return clone(updated);
  }

  async softDelete(id) {
    const current = this.records.get(id);
    if (!current || current.deleted_at) return false;
    current.deleted_at = new Date().toISOString();
    current.updated_at = current.deleted_at;
    return true;
  }

  async findAll({ page = 1, limit = 20, email, role, status, includeDeleted } = {}) {
    let rows = [...this.records.values()];
    if (includeDeleted !== true && includeDeleted !== 'true') rows = rows.filter((u) => !u.deleted_at);
    if (email) rows = rows.filter((u) => u.email.includes(email.trim().toLowerCase()));
    if (role) rows = rows.filter((u) => u.role === role);
    if (status) rows = rows.filter((u) => u.status === status);
    const count = rows.length;
    const offset = (Number(page) - 1) * Number(limit);
    return { rows: clone(rows.slice(offset, offset + Number(limit))), count };
  }
}

export class FakeTokenRepository {
  constructor() {
    this.records = new Map();
  }

  clear() { this.records.clear(); }

  _set(key, value, ttlSeconds) {
    this.records.set(key, { value: clone(value), expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  _get(key) {
    const entry = this.records.get(key);
    if (!entry || entry.expiresAt <= Date.now()) {
      this.records.delete(key);
      return null;
    }
    return clone(entry.value);
  }

  async saveGoogleOAuthState(state, data, ttl = 600) { this._set(`oauth:${state}`, data, ttl); }
  async consumeGoogleOAuthState(state, browserHash) {
    const key = `oauth:${state}`;
    const data = this._get(key);
    if (!data || data.browserHash !== browserHash) return null;
    this.records.delete(key);
    return data;
  }

  async saveRefreshToken(userId, tokenId, tokenHash, metadata = {}, ttl = 604800) {
    this._set(`refresh:${userId}:${tokenId}`, {
      schemaVersion: 1, userId, tokenId, tokenHash, ...metadata
    }, ttl);
    return true;
  }
  async getRefreshToken(userId, tokenId) { return this._get(`refresh:${userId}:${tokenId}`); }
  async revokeRefreshToken(userId, tokenId) { this.records.delete(`refresh:${userId}:${tokenId}`); return true; }
  async revokeAllUserTokens(userId) {
    for (const [key, entry] of this.records.entries()) {
      if (key.startsWith(`refresh:${userId}:`) ||
          (key.startsWith('verify:') && entry.value?.userId === userId)) this.records.delete(key);
    }
    return true;
  }
  async blacklistAccessToken(jti, ttl = 900) { this._set(`blacklist:${jti}`, '1', ttl); return true; }
  async isTokenBlacklisted(jti) { return this._get(`blacklist:${jti}`) === '1'; }
  async saveEmailVerificationToken(token, data, ttl = 86400) { this._set(`verify:${token}`, data, ttl); return true; }
  async getOrCreateEmailVerificationToken(eventId, proposedToken, data, ttl = 86400) {
    const existing = this._get(`verify-event:${eventId}`);
    if (existing) return existing;
    this._set(`verify:${proposedToken}`, { ...data, eventId }, ttl);
    this._set(`verify-event:${eventId}`, proposedToken, ttl);
    return proposedToken;
  }
  async getEmailVerificationToken(token) { return this._get(`verify:${token}`); }
  async deleteEmailVerificationToken(token) {
    const data = this._get(`verify:${token}`);
    this.records.delete(`verify:${token}`);
    if (data?.eventId) this.records.delete(`verify-event:${data.eventId}`);
    return true;
  }
  async deleteEmailVerificationTokensForUser(userId) {
    for (const [key, entry] of this.records.entries()) {
      if (key.startsWith('verify:') && entry.value?.userId === userId) {
        if (entry.value.eventId) this.records.delete(`verify-event:${entry.value.eventId}`);
        this.records.delete(key);
      }
    }
    return true;
  }
}

export class FakeNotificationLogRepository {
  constructor() {
    this.logs = new Map();
  }
  clear() { this.logs.clear(); }
  async create(data) {
    const id = data.id || data._id || crypto.randomUUID();
    const record = {
      _id: id,
      id,
      event_id: data.event_id || data.eventId,
      user_id: data.user_id || data.userId,
      channel: data.channel,
      template: data.template,
      status: data.status || 'SENT',
      provider_response: data.provider_response || data.providerResponse || null,
      timestamp: data.timestamp || new Date().toISOString()
    };
    this.logs.set(id, record);
    return clone(record);
  }
  async findById(id) { return clone(this.logs.get(id) || null); }
  async findByEventAndChannel(eventId, channel) {
    return clone([...this.logs.values()].find(
      (log) => log.event_id === eventId && log.channel === channel
    ) || null);
  }
  async createIfAbsent(data) {
    const existing = await this.findByEventAndChannel(data.event_id || data.eventId, data.channel);
    if (existing) return { log: existing, created: false };
    return { log: await this.create(data), created: true };
  }
  async updateStatus(eventId, channel, status, providerResponse = null) {
    const entry = [...this.logs.entries()].find(([, log]) =>
      log.event_id === eventId && log.channel === channel
    );
    if (!entry) return null;
    const [id, log] = entry;
    const updated = { ...log, status, provider_response: clone(providerResponse) };
    this.logs.set(id, updated);
    return clone(updated);
  }
  async findByUserId(userId, { page = 1, limit = 20, channel, status } = {}) {
    let rows = [...this.logs.values()].filter((log) => log.user_id === userId);
    if (channel) rows = rows.filter((log) => log.channel === channel);
    if (status) rows = rows.filter((log) => log.status === status);
    const count = rows.length;
    const offset = (Number(page) - 1) * Number(limit);
    return { rows: clone(rows.slice(offset, offset + Number(limit))), count };
  }
}

export class FakeNotificationCampaignRepository {
  constructor() { this.campaigns = new Map(); }
  clear() { this.campaigns.clear(); }
  async create(data) {
    const campaignId = data.campaignId || crypto.randomUUID();
    const record = { ...clone(data), campaignId, status: data.status || 'SCHEDULED' };
    this.campaigns.set(campaignId, record);
    return clone(record);
  }
  async findByCampaignId(id) { return clone(this.campaigns.get(id) || null); }
  async findAll({ page = 1, limit = 20, status } = {}) {
    const all = [...this.campaigns.values()].filter((c) => !status || c.status === status).reverse();
    const safePage = Math.max(1, Number(page));
    const safeLimit = Math.min(100, Math.max(1, Number(limit)));
    const start = (safePage - 1) * safeLimit;
    return {
      rows: clone(all.slice(start, start + safeLimit)),
      count: all.length
    };
  }
  async markQueued(id) {
    const current = this.campaigns.get(id);
    if (!current) return null;
    current.status = 'QUEUED';
    delete current.lastEnqueueError;
    return clone(current);
  }
  async recordEnqueueFailure(id, error) {
    const current = this.campaigns.get(id);
    if (!current || current.status !== 'SCHEDULED') return null;
    current.lastEnqueueError = {
      message: error?.message || 'RabbitMQ publish failed',
      occurredAt: new Date().toISOString()
    };
    return clone(current);
  }
  async markProcessing(id, targetCount) {
    const current = this.campaigns.get(id);
    if (!current || current.status !== 'QUEUED') return null;
    current.status = 'PROCESSING';
    current.delivery = { target_count: targetCount, sent_count: 0, failed_count: 0 };
    return clone(current);
  }
  async markCompleted(id, { targetCount, sentCount }) {
    const current = this.campaigns.get(id);
    if (!current) return null;
    current.status = 'COMPLETED';
    current.delivery = { target_count: targetCount, sent_count: sentCount, failed_count: 0 };
    return clone(current);
  }
  async markFailed(id, error) {
    const current = this.campaigns.get(id);
    if (!current) return null;
    current.status = 'FAILED';
    current.delivery = { error: error?.message || 'Campaign failed' };
    return clone(current);
  }
}

export class FakeActivityLogRepository {
  constructor() { this.logs = []; }
  clear() { this.logs.length = 0; }
  async create(data) {
    const forbidden = /password|token|otp|secret|identity[_-]?document/i;
    const metadata = Object.fromEntries(
      Object.entries(clone(data.metadata || {})).filter(([key]) => !forbidden.test(key))
    );
    const record = { ...clone(data), metadata, timestamp: new Date().toISOString() };
    this.logs.push(record);
    return clone(record);
  }
}

export class FakeEmailService {
  constructor() {
    this.sentActivations = [];
    this.sentEmailChangeOtps = [];
    this.sentETickets = [];
    this.sentCampaigns = [];
    this.sentPaymentOtps = [];
  }

  clear() {
    this.sentActivations.length = 0;
    this.sentEmailChangeOtps.length = 0;
    this.sentETickets.length = 0;
    this.sentCampaigns.length = 0;
    this.sentPaymentOtps.length = 0;
  }

  async sendAccountActivation(payload) {
    this.sentActivations.push(clone(payload));
    return { messageId: `fake-activation-${this.sentActivations.length}`, response: '250 accepted' };
  }

  async sendEmailChangeOtp(payload) {
    this.sentEmailChangeOtps.push(clone(payload));
    return { messageId: `fake-email-change-${this.sentEmailChangeOtps.length}`, response: '250 accepted' };
  }

  async sendETicket(payload) {
    this.sentETickets.push(clone(payload));
    return { messageId: `fake-eticket-${this.sentETickets.length}`, response: '250 accepted' };
  }

  async sendCampaign(payload) {
    this.sentCampaigns.push(clone(payload));
    return { messageId: `fake-campaign-${this.sentCampaigns.length}`, response: '250 accepted' };
  }

  async sendPaymentOtp(payload) {
    this.sentPaymentOtps.push(clone(payload));
    return { messageId: `fake-payment-otp-${this.sentPaymentOtps.length}`, response: '250 accepted' };
  }
}

export const fakeUserRepository = new FakeUserRepository();
export const fakeTokenRepository = new FakeTokenRepository();
export const fakeNotificationLogRepository = new FakeNotificationLogRepository();
export const fakeNotificationCampaignRepository = new FakeNotificationCampaignRepository();
export const fakeActivityLogRepository = new FakeActivityLogRepository();
export const fakeEmailService = new FakeEmailService();

export const installTestRepositories = () => {
  fakeUserRepository.clear();
  fakeTokenRepository.clear();
  fakeNotificationLogRepository.clear();
  fakeNotificationCampaignRepository.clear();
  fakeActivityLogRepository.clear();
  fakeEmailService.clear();
  tokenService.tokenRepository = fakeTokenRepository;
  authService.userRepository = fakeUserRepository;
  authService.tokenRepository = fakeTokenRepository;
  authService.tokenService = tokenService;
  authService.activityLogRepository = fakeActivityLogRepository;
  authService.userRegisteredPublisher = async (userId, metadata = {}) => ({
    eventId: crypto.randomUUID(),
    eventType: 'UserRegistered',
    payload: { userId },
    correlationId: metadata.correlationId || crypto.randomUUID()
  });
  userService.userRepository = fakeUserRepository;
  userService.tokenRepository = fakeTokenRepository;
  userService.activityLogRepository = fakeActivityLogRepository;
  userService.email = fakeEmailService;
  notificationService.repo = fakeNotificationLogRepository;
  notificationService.campaignRepository = fakeNotificationCampaignRepository;
  notificationService.publisher = async () => true;
  return {
    userRepository: fakeUserRepository,
    tokenRepository: fakeTokenRepository,
    notificationLogRepository: fakeNotificationLogRepository,
    notificationCampaignRepository: fakeNotificationCampaignRepository,
    activityLogRepository: fakeActivityLogRepository,
    emailService: fakeEmailService
  };
};
