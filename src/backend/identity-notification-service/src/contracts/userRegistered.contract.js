import { z } from 'zod';

export const USER_REGISTERED_EVENT_TYPE = 'UserRegistered';
export const USER_REGISTERED_EVENT_VERSION = 1;
export const USER_REGISTERED_ROUTING_KEY = 'identity.user.registered';

export const userRegisteredEventSchema = z
  .object({
    eventId: z.string().uuid(),
    eventType: z.literal(USER_REGISTERED_EVENT_TYPE),
    eventVersion: z.literal(USER_REGISTERED_EVENT_VERSION),
    occurredAt: z.string().datetime({ offset: true }),
    producer: z.literal('identity-notification-service'),
    correlationId: z.string().uuid(),
    causationId: z.string().uuid(),
    payload: z.object({ userId: z.string().uuid() }).strict()
  })
  .strict();

export const validateUserRegisteredEvent = (event) => userRegisteredEventSchema.parse(event);
