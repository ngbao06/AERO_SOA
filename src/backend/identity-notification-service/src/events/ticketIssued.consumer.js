import {
  TICKET_ISSUED_EVENT_TYPE,
  TICKET_ISSUED_ROUTING_KEY,
  validateTicketIssuedEvent
} from '../contracts/ticketIssued.contract.js';
import { userRepository } from '../repositories/user.repository.js';
import { notificationLogRepository } from '../repositories/notificationLog.repository.js';
import { emailService } from '../services/notification/email.service.js';
import { NonRetryableNotificationError } from './notification.errors.js';

export { TICKET_ISSUED_EVENT_TYPE, TICKET_ISSUED_ROUTING_KEY };

export class TicketIssuedHandler {
  constructor({
    users = userRepository,
    notifications = notificationLogRepository,
    email = emailService
  } = {}) {
    this.users = users;
    this.notifications = notifications;
    this.email = email;
  }

  async handle(rawEvent, { isRetry = false } = {}) {
    let event;
    try {
      event = validateTicketIssuedEvent(rawEvent);
    } catch (error) {
      throw new NonRetryableNotificationError(`Invalid TicketIssued event: ${error.message}`);
    }

    const existing = await this.notifications.findByEventAndChannel(event.eventId, 'EMAIL');
    if (existing?.status === 'SENT') return { duplicate: true, log: existing };
    if (existing?.status === 'RETRYING' && !isRetry) {
      return { duplicate: true, inProgress: true, log: existing };
    }

    const user = await this.users.findById(event.payload.userId);
    if (!user) throw new NonRetryableNotificationError('TicketIssued refers to a missing user');
    if (user.status !== 'ACTIVE') {
      throw new NonRetryableNotificationError('TicketIssued recipient is not active');
    }

    if (!existing) {
      const claim = await this.notifications.createIfAbsent({
        eventId: event.eventId,
        userId: user.id,
        channel: 'EMAIL',
        template: 'E_TICKET',
        status: 'RETRYING'
      });
      if (!claim.created && claim.log?.status === 'SENT') {
        return { duplicate: true, log: claim.log };
      }
      if (!claim.created && claim.log?.status === 'RETRYING' && !isRetry) {
        return { duplicate: true, inProgress: true, log: claim.log };
      }
    }

    const providerResponse = await this.email.sendETicket({ to: user.email, event });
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
    await this.notifications.updateStatus(event.eventId, 'EMAIL', 'FAILED', {
      error: error?.name || 'DeliveryError'
    });
  }
}

export const ticketIssuedHandler = new TicketIssuedHandler();
export default ticketIssuedHandler;
