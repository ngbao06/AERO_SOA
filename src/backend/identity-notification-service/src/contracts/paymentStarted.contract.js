import { z } from 'zod';

export const PAYMENT_STARTED_EVENT_TYPE = 'PaymentStarted';
export const PAYMENT_STARTED_ROUTING_KEY = 'payment.started';

export const paymentStartedEventSchema = z.object({
  eventId: z.string().uuid(),
  eventType: z.literal(PAYMENT_STARTED_EVENT_TYPE),
  eventVersion: z.literal(1),
  occurredAt: z.string().datetime({ offset: true }),
  producer: z.string().min(1),
  correlationId: z.string().uuid(),
  causationId: z.string().uuid().optional(),
  payload: z.object({
    paymentId: z.string().uuid(),
    bookingId: z.string().uuid(),
    userId: z.string().uuid()
  }).strict()
}).strict();

export const validatePaymentStartedEvent = (event) => paymentStartedEventSchema.parse(event);
