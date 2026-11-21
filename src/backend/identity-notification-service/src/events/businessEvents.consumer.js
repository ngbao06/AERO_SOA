import { redisClient } from '../config/redis.js';
import { bookingInternalClient } from '../clients/booking.client.js';
import { userRepository } from '../repositories/user.repository.js';
import { notificationLogRepository } from '../repositories/notificationLog.repository.js';
import { emailService } from '../services/notification/email.service.js';
import { websocketService } from '../services/notification/websocket.service.js';
import {
  PAYMENT_FAILED_EVENT_TYPE,
  PAYMENT_FAILED_ROUTING_KEY,
  validatePaymentFailedEvent
} from '../contracts/paymentFailed.contract.js';
import {
  FLIGHT_STATUS_CHANGED_EVENT_TYPE,
  FLIGHT_DEPARTED_EVENT_TYPE,
  FLIGHT_COMPLETED_EVENT_TYPE,
  FLIGHT_STATUS_CHANGED_ROUTING_KEY,
  FLIGHT_DEPARTED_ROUTING_KEY,
  FLIGHT_COMPLETED_ROUTING_KEY,
  validateFlightEvent
} from '../contracts/flightEvent.contract.js';
import { NonRetryableNotificationError } from './notification.errors.js';

export const VOUCHER_ASSIGNED_EVENT_TYPE = 'VoucherAssigned';
export const VOUCHER_ASSIGNED_ROUTING_KEY = 'loyalty.voucher.assigned';

export {
  PAYMENT_FAILED_EVENT_TYPE,
  PAYMENT_FAILED_ROUTING_KEY,
  FLIGHT_STATUS_CHANGED_EVENT_TYPE,
  FLIGHT_DEPARTED_EVENT_TYPE,
  FLIGHT_COMPLETED_EVENT_TYPE,
  FLIGHT_STATUS_CHANGED_ROUTING_KEY,
  FLIGHT_DEPARTED_ROUTING_KEY,
  FLIGHT_COMPLETED_ROUTING_KEY
};

async function recordFailureForHandler(notifications, { eventId, userId, template, error }) {
  if (!eventId) return;
  if (typeof notifications.recordFailure === 'function') {
    await notifications.recordFailure({
      eventId,
      channel: 'EMAIL',
      userId,
      template,
      error
    });
  } else {
    await notifications.updateStatus(
      eventId,
      'EMAIL',
      'FAILED',
      { error: error?.name || 'DeliveryError', message: error?.message || 'Delivery failed' },
      { userId, template }
    );
  }
}

export class PaymentFailedHandler {
  constructor({
    users = userRepository,
    notifications = notificationLogRepository,
    email = emailService,
    redis = redisClient,
    bookingClient = bookingInternalClient,
    websocket = websocketService
  } = {}) {
    this.users = users;
    this.notifications = notifications;
    this.email = email;
    this.redis = redis;
    this.bookingClient = bookingClient;
    this.websocket = websocket;
  }

  async resolveUserId(event) {
    if (event.payload.userId) return event.payload.userId;

    let bookingLookupError = null;
    // Authoritative lookup via Booking Service internal contract (respects Database-per-Service)
    if (event.payload.bookingId && typeof this.bookingClient?.getBookingOwner === 'function') {
      try {
        const ownerId = await this.bookingClient.getBookingOwner(event.payload.bookingId);
        if (ownerId) return ownerId;
      } catch (error) {
        bookingLookupError = error;
      }
    }

    // Legacy fallback if payment session metadata was cached in Redis
    if (typeof this.redis?.get !== 'function') {
      if (bookingLookupError) throw bookingLookupError;
      return null;
    }
    try {
      const cached = await this.redis.get(`payment:otp:${event.payload.paymentId}`);
      if (!cached) {
        if (bookingLookupError) throw bookingLookupError;
        return null;
      }
      const parsed = JSON.parse(cached);
      if (parsed?.userId) return parsed.userId;
      if (bookingLookupError) throw bookingLookupError;
      return null;
    } catch (error) {
      if (bookingLookupError) throw bookingLookupError;
      if (error instanceof SyntaxError) return null;
      throw error;
    }
  }

  async handle(rawEvent, { isRetry = false } = {}) {
    let event;
    try {
      event = validatePaymentFailedEvent(rawEvent);
    } catch (error) {
      throw new NonRetryableNotificationError(`Invalid PaymentFailed event: ${error.message}`);
    }

    const existing = await this.notifications.findByEventAndChannel(event.eventId, 'EMAIL');
    if (existing?.status === 'SENT') return { duplicate: true, log: existing };
    if (existing?.status === 'RETRYING' && !isRetry) {
      return { duplicate: true, inProgress: true, log: existing };
    }

    const userId = await this.resolveUserId(event);
    if (!userId) {
      throw new NonRetryableNotificationError(
        `PaymentFailed recipient could not be resolved for booking ${event.payload.bookingId}`
      );
    }

    const user = await this.users.findById(userId);
    if (!user || user.status !== 'ACTIVE') {
      return { duplicate: false, delivered: false, reason: 'RECIPIENT_INACTIVE_OR_MISSING' };
    }

    if (!existing) {
      const claim = await this.notifications.createIfAbsent({
        eventId: event.eventId,
        userId: user.id,
        channel: 'EMAIL',
        template: 'PAYMENT_FAILED',
        status: 'RETRYING'
      });
      if (!claim.created && claim.log?.status === 'SENT') {
        return { duplicate: true, log: claim.log };
      }
      if (!claim.created && claim.log?.status === 'RETRYING' && !isRetry) {
        return { duplicate: true, inProgress: true, log: claim.log };
      }
    }

    const response = await this.email.sendPaymentFailedNotice({
      to: user.email,
      fullName: user.full_name,
      bookingId: event.payload.bookingId,
      paymentId: event.payload.paymentId,
      code: event.payload.code,
      reason: event.payload.reason
    });
    const log = await this.notifications.updateStatus(event.eventId, 'EMAIL', 'SENT', response);

    if (this.websocket?.io) {
      try {
        this.websocket.emitToUser(user.id, {
          type: PAYMENT_FAILED_EVENT_TYPE,
          eventId: event.eventId,
          bookingId: event.payload.bookingId,
          paymentId: event.payload.paymentId,
          code: event.payload.code,
          reason: event.payload.reason,
          occurredAt: event.occurredAt
        });
      } catch (wsError) {
        console.warn('[NotificationWorker] WebSocket emit for PaymentFailed skipped:', wsError.message);
      }
    }

    return { duplicate: false, delivered: true, log };
  }

  async markFailed(event, error) {
    await recordFailureForHandler(this.notifications, {
      eventId: event?.eventId,
      userId: event?.payload?.userId,
      template: 'PAYMENT_FAILED',
      error
    });
  }
}

export class FlightEventHandler {
  constructor({
    users = userRepository,
    notifications = notificationLogRepository,
    email = emailService,
    bookingClient = bookingInternalClient,
    websocket = websocketService
  } = {}) {
    this.users = users;
    this.notifications = notifications;
    this.email = email;
    this.bookingClient = bookingClient;
    this.websocket = websocket;
  }

  _extractStatusDetails(event) {
    if (event.eventType === FLIGHT_STATUS_CHANGED_EVENT_TYPE) {
      return {
        oldStatus: event.payload.oldStatus,
        newStatus: event.payload.newStatus,
        estimatedDepartureTime: event.payload.estimatedDepartureTime,
        reason: event.payload.reason
      };
    }
    if (event.eventType === FLIGHT_DEPARTED_EVENT_TYPE) {
      return {
        oldStatus: event.payload.previousStatus,
        newStatus: event.payload.newStatus,
        reason: 'Flight has departed'
      };
    }
    return {
      oldStatus: 'DEPARTED',
      newStatus: 'COMPLETED',
      reason: 'Flight completed'
    };
  }

  async handle(rawEvent, { isRetry = false } = {}) {
    let event;
    try {
      event = validateFlightEvent(rawEvent);
    } catch (error) {
      throw new NonRetryableNotificationError(`Invalid Flight event: ${error.message}`);
    }

    let resolvedRecipients = [
      ...(event.payload.userId ? [event.payload.userId] : []),
      ...(event.payload.affectedUserIds || [])
    ];

    if (
      resolvedRecipients.length === 0 &&
      event.payload.flightId &&
      typeof this.bookingClient?.getAffectedPassengers === 'function'
    ) {
      const lookedUp = await this.bookingClient.getAffectedPassengers(event.payload.flightId);
      if (Array.isArray(lookedUp) && lookedUp.length > 0) {
        resolvedRecipients = lookedUp;
      }
    }

    const recipients = [...new Set(resolvedRecipients)];
    const details = this._extractStatusDetails(event);

    if (recipients.length === 0) {
      if (this.websocket?.io) {
        try {
          this.websocket.io.emit('flight_status_updated', {
            type: event.eventType,
            eventId: event.eventId,
            flightId: event.payload.flightId,
            ...details,
            occurredAt: event.occurredAt
          });
        } catch (wsError) {
          console.warn('[NotificationWorker] WebSocket broadcast for Flight event skipped:', wsError.message);
        }
      }
      return { duplicate: false, delivered: false, broadcast: true };
    }

    const logs = [];
    for (const userId of recipients) {
      const eventKey = recipients.length === 1 && event.payload.userId === userId
        ? event.eventId
        : `${event.eventId}:${userId}`;
      const existing = await this.notifications.findByEventAndChannel(eventKey, 'EMAIL');
      if (existing?.status === 'SENT') {
        logs.push(existing);
        continue;
      }
      if (existing?.status === 'RETRYING' && !isRetry) {
        continue;
      }

      const user = await this.users.findById(userId);
      if (!user || user.status !== 'ACTIVE') {
        continue;
      }

      if (!existing) {
        const claim = await this.notifications.createIfAbsent({
          eventId: eventKey,
          userId: user.id,
          channel: 'EMAIL',
          template: 'FLIGHT_STATUS_CHANGED',
          status: 'RETRYING'
        });
        if (!claim.created && claim.log?.status === 'SENT') {
          logs.push(claim.log);
          continue;
        }
        if (!claim.created && claim.log?.status === 'RETRYING' && !isRetry) {
          continue;
        }
      }

      const response = await this.email.sendFlightStatusNotice({
        to: user.email,
        fullName: user.full_name,
        flightId: event.payload.flightId,
        ...details
      });
      const log = await this.notifications.updateStatus(eventKey, 'EMAIL', 'SENT', response);
      logs.push(log);

      if (this.websocket?.io) {
        try {
          this.websocket.emitToUser(user.id, {
            type: event.eventType,
            eventId: event.eventId,
            flightId: event.payload.flightId,
            ...details,
            occurredAt: event.occurredAt
          });
        } catch (wsError) {
          console.warn('[NotificationWorker] WebSocket emit for Flight event skipped:', wsError.message);
        }
      }
    }

    return { duplicate: false, delivered: logs.length > 0, logs };
  }

  async markFailed(event, error) {
    await recordFailureForHandler(this.notifications, {
      eventId: event?.eventId,
      userId: event?.payload?.userId,
      template: 'FLIGHT_STATUS_CHANGED',
      error
    });
  }
}

export class VoucherAssignedHandler {
  constructor({
    users = userRepository,
    notifications = notificationLogRepository,
    email = emailService,
    websocket = websocketService
  } = {}) {
    this.users = users;
    this.notifications = notifications;
    this.email = email;
    this.websocket = websocket;
  }

  async handle(rawEvent, { isRetry = false } = {}) {
    const eventId = rawEvent?.eventId;
    const payload = rawEvent?.payload || rawEvent;
    const userId = payload?.userId;
    const code = payload?.code;

    if (!eventId || !userId || !code) {
      throw new NonRetryableNotificationError('Invalid VoucherAssigned event: eventId, userId, and code are required');
    }

    const existing = await this.notifications.findByEventAndChannel(eventId, 'EMAIL');
    if (existing?.status === 'SENT') return { duplicate: true, log: existing };
    if (existing?.status === 'RETRYING' && !isRetry) {
      return { duplicate: true, inProgress: true, log: existing };
    }

    const user = await this.users.findById(userId);
    if (!user || user.status !== 'ACTIVE') {
      return { duplicate: false, delivered: false, reason: 'RECIPIENT_INACTIVE_OR_MISSING' };
    }

    if (!existing) {
      const claim = await this.notifications.createIfAbsent({
        eventId,
        userId: user.id,
        channel: 'EMAIL',
        template: 'VOUCHER_ASSIGNED',
        status: 'RETRYING'
      });
      if (!claim.created && claim.log?.status === 'SENT') {
        return { duplicate: true, log: claim.log };
      }
      if (!claim.created && claim.log?.status === 'RETRYING' && !isRetry) {
        return { duplicate: true, inProgress: true, log: claim.log };
      }
    }

    const response = await this.email.sendVoucherAssigned({
      to: user.email,
      fullName: user.full_name,
      code,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      expiresAt: payload.expiresAt
    });
    const log = await this.notifications.updateStatus(eventId, 'EMAIL', 'SENT', response);

    if (this.websocket?.io) {
      try {
        this.websocket.emitToUser(user.id, {
          type: VOUCHER_ASSIGNED_EVENT_TYPE,
          eventId,
          code,
          discountType: payload.discountType,
          discountValue: payload.discountValue,
          expiresAt: payload.expiresAt,
          occurredAt: rawEvent.occurredAt || new Date().toISOString()
        });
      } catch (wsError) {
        console.warn('[NotificationWorker] WebSocket emit for VoucherAssigned skipped:', wsError.message);
      }
    }

    return { duplicate: false, delivered: true, log };
  }

  async markFailed(event, error) {
    await recordFailureForHandler(this.notifications, {
      eventId: event?.eventId,
      userId: event?.payload?.userId,
      template: 'VOUCHER_ASSIGNED',
      error
    });
  }
}
