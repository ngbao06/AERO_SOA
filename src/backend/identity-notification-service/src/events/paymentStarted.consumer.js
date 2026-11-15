import crypto from 'node:crypto';
import env from '../config/env.js';
import { redisClient } from '../config/redis.js';
import { userRepository } from '../repositories/user.repository.js';
import { notificationLogRepository } from '../repositories/notificationLog.repository.js';
import { emailService } from '../services/notification/email.service.js';
import { validatePaymentStartedEvent, PAYMENT_STARTED_EVENT_TYPE, PAYMENT_STARTED_ROUTING_KEY } from '../contracts/paymentStarted.contract.js';
import { NonRetryableNotificationError } from './notification.errors.js';

export { PAYMENT_STARTED_EVENT_TYPE, PAYMENT_STARTED_ROUTING_KEY };

const otpFor = (eventId) => {
  if (!env.ENCRYPTION_KEY) throw new Error('ENCRYPTION_KEY is required for payment OTP generation');
  const digest = crypto.createHmac('sha256', env.ENCRYPTION_KEY).update(eventId).digest();
  return String(digest.readUInt32BE(0) % 1000000).padStart(6, '0');
};

export class PaymentStartedHandler {
  constructor({ users = userRepository, notifications = notificationLogRepository, email = emailService, redis = redisClient } = {}) {
    this.users = users; this.notifications = notifications; this.email = email; this.redis = redis;
  }
  async handle(rawEvent, { isRetry = false } = {}) {
    let event;
    try { event = validatePaymentStartedEvent(rawEvent); } catch (error) { throw new NonRetryableNotificationError(`Invalid PaymentStarted event: ${error.message}`); }
    const existing = await this.notifications.findByEventAndChannel(event.eventId, 'EMAIL');
    if (existing?.status === 'SENT') return { duplicate: true, log: existing };
    if (existing?.status === 'RETRYING' && !isRetry) return { duplicate: true, inProgress: true, log: existing };
    const user = await this.users.findById(event.payload.userId);
    if (!user || user.status !== 'ACTIVE') throw new NonRetryableNotificationError('PaymentStarted recipient is missing or inactive');
    const expiresAt = Date.parse(event.occurredAt) + 300000;
    const ttl = Math.ceil((expiresAt - Date.now()) / 1000);
    if (ttl <= 0) throw new NonRetryableNotificationError('PaymentStarted OTP window has expired');
    const otp = otpFor(event.eventId);
    const otpHash = crypto.createHash('sha256').update(otp).digest('hex');
    await this.redis.set(`payment:otp:${event.payload.paymentId}`, JSON.stringify({ eventId: event.eventId, otpHash, userId: user.id }), 'EX', Math.min(300, ttl), 'NX');
    if (!existing) await this.notifications.createIfAbsent({ eventId: event.eventId, userId: user.id, channel: 'EMAIL', template: 'PAYMENT_OTP', status: 'RETRYING' });
    const response = await this.email.sendPaymentOtp({ to: user.email, fullName: user.full_name, otp, paymentId: event.payload.paymentId, expiresInMinutes: 5 });
    const log = await this.notifications.updateStatus(event.eventId, 'EMAIL', 'SENT', response);
    return { duplicate: false, log };
  }
  async markFailed(event, error) {
    if (!event?.eventId) return;
    if (typeof this.notifications.recordFailure === 'function') {
      await this.notifications.recordFailure({
        eventId: event.eventId,
        channel: 'EMAIL',
        userId: event.payload?.userId,
        template: 'PAYMENT_OTP',
        error
      });
    } else {
      await this.notifications.updateStatus(
        event.eventId,
        'EMAIL',
        'FAILED',
        { error: error?.name || 'DeliveryError', message: error?.message || 'Delivery failed' },
        { userId: event.payload?.userId, template: 'PAYMENT_OTP' }
      );
    }
  }
}

export const paymentStartedHandler = new PaymentStartedHandler();
