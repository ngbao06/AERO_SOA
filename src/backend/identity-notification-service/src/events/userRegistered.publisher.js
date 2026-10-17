import crypto from 'crypto';
import { publishEvent } from '../config/rabbitmq.js';
import {
  USER_REGISTERED_EVENT_TYPE,
  USER_REGISTERED_EVENT_VERSION,
  USER_REGISTERED_ROUTING_KEY,
  validateUserRegisteredEvent
} from '../contracts/userRegistered.contract.js';

const asUuid = (value, fallback) => {
  if (typeof value !== 'string') return fallback;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : fallback;
};

export const buildUserRegisteredEvent = (userId, metadata = {}) => {
  const eventId = crypto.randomUUID();
  const correlationId = asUuid(metadata.correlationId, eventId);
  const causationId = asUuid(metadata.causationId, correlationId);

  return validateUserRegisteredEvent({
    eventId,
    eventType: USER_REGISTERED_EVENT_TYPE,
    eventVersion: USER_REGISTERED_EVENT_VERSION,
    occurredAt: new Date().toISOString(),
    producer: 'identity-notification-service',
    correlationId,
    causationId,
    payload: { userId }
  });
};

export const publishUserRegistered = async (userId, metadata = {}, publisher = publishEvent) => {
  const event = buildUserRegisteredEvent(userId, metadata);
  await publisher(USER_REGISTERED_ROUTING_KEY, event);
  return event;
};

export default publishUserRegistered;
