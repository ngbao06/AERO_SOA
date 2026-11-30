import crypto from 'crypto';
import env from '../config/env.js';
import { getChannel, NOTIFICATION_RETRY_STAGES, publishMessage } from '../config/rabbitmq.js';
import {
  USER_REGISTERED_EVENT_TYPE,
  USER_REGISTERED_ROUTING_KEY,
  validateUserRegisteredEvent
} from '../contracts/userRegistered.contract.js';
import { userRepository } from '../repositories/user.repository.js';
import { tokenRepository } from '../repositories/token.repository.js';
import { notificationLogRepository } from '../repositories/notificationLog.repository.js';
import { emailService } from '../services/notification/email.service.js';
import { NonRetryableNotificationError } from './notification.errors.js';
import {
  TicketIssuedHandler,
  TICKET_ISSUED_EVENT_TYPE,
  TICKET_ISSUED_ROUTING_KEY
} from './ticketIssued.consumer.js';
import { ticketPushHandler } from '../services/notification/websocket.service.js';
import { CampaignSendHandler, CAMPAIGN_SEND_EVENT_TYPE, CAMPAIGN_SEND_ROUTING_KEY } from './campaignSend.consumer.js';
import { PaymentStartedHandler, PAYMENT_STARTED_EVENT_TYPE, PAYMENT_STARTED_ROUTING_KEY } from './paymentStarted.consumer.js';
import {
  PaymentFailedHandler,
  FlightEventHandler,
  VoucherAssignedHandler,
  PAYMENT_FAILED_EVENT_TYPE,
  PAYMENT_FAILED_ROUTING_KEY,
  FLIGHT_STATUS_CHANGED_EVENT_TYPE,
  FLIGHT_DEPARTED_EVENT_TYPE,
  FLIGHT_COMPLETED_EVENT_TYPE,
  FLIGHT_STATUS_CHANGED_ROUTING_KEY,
  FLIGHT_DEPARTED_ROUTING_KEY,
  FLIGHT_COMPLETED_ROUTING_KEY,
  VOUCHER_ASSIGNED_EVENT_TYPE,
  VOUCHER_ASSIGNED_ROUTING_KEY
} from './businessEvents.consumer.js';

export { NonRetryableNotificationError };

export class UserRegisteredHandler {
  constructor({
    users = userRepository,
    tokens = tokenRepository,
    notifications = notificationLogRepository,
    email = emailService
  } = {}) {
    this.users = users;
    this.tokens = tokens;
    this.notifications = notifications;
    this.email = email;
  }

  async handle(rawEvent, { isRetry = false } = {}) {
    let event;
    try {
      event = validateUserRegisteredEvent(rawEvent);
    } catch (error) {
      throw new NonRetryableNotificationError(`Invalid UserRegistered event: ${error.message}`);
    }

    const existing = await this.notifications.findByEventAndChannel(event.eventId, 'EMAIL');
    if (existing?.status === 'SENT') return { duplicate: true, log: existing };
    if (existing?.status === 'RETRYING' && !isRetry) {
      return { duplicate: true, inProgress: true, log: existing };
    }

    const user = await this.users.findById(event.payload.userId);
    if (!user) throw new NonRetryableNotificationError('UserRegistered refers to a missing user');
    if (user.status !== 'PENDING_VERIFICATION') {
      throw new NonRetryableNotificationError('User is not pending email verification');
    }

    if (!existing) {
      const claim = await this.notifications.createIfAbsent({
        eventId: event.eventId,
        userId: user.id,
        channel: 'EMAIL',
        template: 'ACCOUNT_ACTIVATION',
        status: 'RETRYING'
      });
      if (!claim.created && claim.log?.status === 'SENT') {
        return { duplicate: true, log: claim.log };
      }
      if (!claim.created && claim.log?.status === 'RETRYING' && !isRetry) {
        return { duplicate: true, inProgress: true, log: claim.log };
      }
    }

    const token = await this.tokens.getOrCreateEmailVerificationToken(
      event.eventId,
      crypto.randomUUID(),
      { userId: user.id, email: user.email },
      86400
    );

    const providerResponse = await this.email.sendAccountActivation({
      to: user.email,
      fullName: user.full_name,
      token
    });
    const log = await this.notifications.updateStatus(
      event.eventId,
      'EMAIL',
      'SENT',
      providerResponse
    );
    return { duplicate: false, log };
  }

  async markFailed(event, error) {
    if (!event?.eventId) return;
    if (typeof this.notifications.recordFailure === 'function') {
      await this.notifications.recordFailure({
        eventId: event.eventId,
        channel: 'EMAIL',
        userId: event.payload?.userId,
        template: 'ACCOUNT_ACTIVATION',
        error
      });
    } else {
      await this.notifications.updateStatus(
        event.eventId,
        'EMAIL',
        'FAILED',
        { error: error?.name || 'DeliveryError', message: error?.message || 'Delivery failed' },
        { userId: event.payload?.userId, template: 'ACCOUNT_ACTIVATION' }
      );
    }
  }
}

const parseMessage = (message) => {
  try {
    return JSON.parse(message.content.toString('utf8'));
  } catch {
    throw new NonRetryableNotificationError('Message body is not valid JSON');
  }
};

export const startNotificationConsumer = async ({
  channel = getChannel(),
  handler = new UserRegisteredHandler(),
  ticketHandler = new TicketIssuedHandler(),
  campaignHandler = new CampaignSendHandler(),
  paymentHandler = new PaymentStartedHandler(),
  paymentFailedHandler = new PaymentFailedHandler(),
  flightEventHandler = new FlightEventHandler(),
  voucherAssignedHandler = new VoucherAssignedHandler(),
  pushHandler = ticketPushHandler,
  retryPublisher = publishMessage
} = {}) => {
  if (!env.NOTIFICATION_WORKER.ENABLED) return { close: async () => {} };
  await channel.prefetch(env.NOTIFICATION_WORKER.PREFETCH);

  let consumerTag;
  const result = await channel.consume(env.RABBITMQ.QUEUES.NOTIFICATION_EVENTS, async (message) => {
    if (!message) return;
    let event;
    let selectedHandler;
    let failureHandler;
    let isTicketIssued = false;
    try {
      event = parseMessage(message);
      const routingKey = message.fields?.routingKey;
      if (routingKey === env.RABBITMQ.ROUTING_KEYS.RETRY_RETURN) {
        if (event?.eventType === USER_REGISTERED_EVENT_TYPE) selectedHandler = handler;
        if (event?.eventType === TICKET_ISSUED_EVENT_TYPE) {
          selectedHandler = ticketHandler;
          isTicketIssued = true;
        }
        if (event?.eventType === CAMPAIGN_SEND_EVENT_TYPE || event?.campaignId) selectedHandler = campaignHandler;
        if (event?.eventType === PAYMENT_STARTED_EVENT_TYPE) selectedHandler = paymentHandler;
        if (event?.eventType === PAYMENT_FAILED_EVENT_TYPE) selectedHandler = paymentFailedHandler;
        if (event?.eventType === VOUCHER_ASSIGNED_EVENT_TYPE) selectedHandler = voucherAssignedHandler;
        if (
          event?.eventType === FLIGHT_STATUS_CHANGED_EVENT_TYPE ||
          event?.eventType === FLIGHT_DEPARTED_EVENT_TYPE ||
          event?.eventType === FLIGHT_COMPLETED_EVENT_TYPE
        ) {
          selectedHandler = flightEventHandler;
        }
      } else if (routingKey === USER_REGISTERED_ROUTING_KEY) {
        selectedHandler = handler;
      } else if (routingKey === TICKET_ISSUED_ROUTING_KEY) {
        selectedHandler = ticketHandler;
        isTicketIssued = true;
      } else if (routingKey === CAMPAIGN_SEND_ROUTING_KEY) {
        selectedHandler = campaignHandler;
      } else if (routingKey === VOUCHER_ASSIGNED_ROUTING_KEY) {
        selectedHandler = voucherAssignedHandler;
      } else if (routingKey === PAYMENT_STARTED_ROUTING_KEY) {
        selectedHandler = paymentHandler;
      } else if (routingKey === PAYMENT_FAILED_ROUTING_KEY) {
        selectedHandler = paymentFailedHandler;
      } else if (
        routingKey === FLIGHT_STATUS_CHANGED_ROUTING_KEY ||
        routingKey === FLIGHT_DEPARTED_ROUTING_KEY ||
        routingKey === FLIGHT_COMPLETED_ROUTING_KEY
      ) {
        selectedHandler = flightEventHandler;
      }
      if (!selectedHandler) {
        channel.nack(message, false, false);
        console.warn('[NotificationWorker] Dead-lettered message for an unimplemented later-phase handler');
        return;
      }
      const retryCount = Number(message.properties?.headers?.['x-notification-retry-count'] || 0);
      if (isTicketIssued) {
        let emailError = null;
        let pushError = null;
        const isRetry = retryCount > 0 || message.fields?.redelivered === true;

        try {
          await ticketHandler.handle(event, { isRetry });
        } catch (err) {
          emailError = err;
        }

        try {
          await pushHandler.handle(event, { isRetry });
        } catch (err) {
          pushError = err;
        }

        if (emailError || pushError) {
          const hasNonRetryable =
            emailError instanceof NonRetryableNotificationError ||
            pushError instanceof NonRetryableNotificationError;
          const retryable = !hasNonRetryable;

          if (retryable && retryCount < env.NOTIFICATION_WORKER.MAX_RETRIES) {
            const stage = NOTIFICATION_RETRY_STAGES[retryCount];
            try {
              await retryPublisher(
                env.RABBITMQ.EXCHANGES.NOTIFICATION_RETRY,
                env.RABBITMQ.ROUTING_KEYS[stage.routingKey],
                event || parseMessage(message),
                { headers: { 'x-notification-retry-count': retryCount + 1 } }
              );
              channel.ack(message);
              return;
            } catch (publishError) {
              console.error('[NotificationWorker] Retry publish failed:', publishError.message);
              channel.nack(message, false, true);
              return;
            }
          }

          // Unretryable or max retries exhausted: mark failed channels
          try {
            if (emailError) {
              await ticketHandler.markFailed(event, emailError);
            }
            if (pushError) {
              await pushHandler.markFailed(event, pushError);
            }
            if (emailError instanceof NonRetryableNotificationError && !pushError) {
              const pushLog = await pushHandler.notifications?.findByEventAndChannel?.(event?.eventId, 'PUSH');
              if (pushLog?.status !== 'SENT') {
                await pushHandler.markFailed(event, emailError);
              }
            }
            if (pushError instanceof NonRetryableNotificationError && !emailError) {
              const emailLog = await ticketHandler.notifications?.findByEventAndChannel?.(event?.eventId, 'EMAIL');
              if (emailLog?.status !== 'SENT') {
                await ticketHandler.markFailed(event, pushError);
              }
            }
          } catch (statusError) {
            console.error('[NotificationWorker] Failed to persist final delivery status:', statusError.message);
            channel.nack(message, false, true);
            return;
          }

          channel.nack(message, false, false);
          return;
        }

        channel.ack(message);
        return;
      }

      failureHandler = selectedHandler;
      await selectedHandler.handle(event, {
        isRetry: retryCount > 0 || message.fields?.redelivered === true
      });
      channel.ack(message);
    } catch (error) {
      const retryCount = Number(message.properties?.headers?.['x-notification-retry-count'] || 0);
      const retryable = !(error instanceof NonRetryableNotificationError);
      if (retryable && retryCount < env.NOTIFICATION_WORKER.MAX_RETRIES) {
        const stage = NOTIFICATION_RETRY_STAGES[retryCount];
        try {
          await retryPublisher(
            env.RABBITMQ.EXCHANGES.NOTIFICATION_RETRY,
            env.RABBITMQ.ROUTING_KEYS[stage.routingKey],
            event || parseMessage(message),
            { headers: { 'x-notification-retry-count': retryCount + 1 } }
          );
          channel.ack(message);
          return;
        } catch (publishError) {
          console.error('[NotificationWorker] Retry publish failed:', publishError.message);
          channel.nack(message, false, true);
          return;
        }
      }
      try {
        await failureHandler?.markFailed(event, error);
      } catch (statusError) {
        console.error('[NotificationWorker] Failed to persist final delivery status:', statusError.message);
        channel.nack(message, false, true);
        return;
      }
      channel.nack(message, false, false);
    }
  }, { noAck: false });
  consumerTag = result.consumerTag;
  console.log(`[NotificationWorker] Consuming UserRegistered, TicketIssued, PaymentStarted, PaymentFailed, Flight events and CampaignSend from [${env.RABBITMQ.QUEUES.NOTIFICATION_EVENTS}]`);

  return {
    close: async () => {
      if (consumerTag) await channel.cancel(consumerTag);
      consumerTag = null;
    }
  };
};

export const startUserRegisteredConsumer = startNotificationConsumer;
export default startNotificationConsumer;
