import { z } from 'zod';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidString = () => z.string().regex(UUID_REGEX, 'Invalid UUID format');

export const PAYMENT_FAILED_EVENT_TYPE = 'PaymentFailed';
export const PAYMENT_FAILED_ROUTING_KEY = 'payment.failed';

export const paymentFailedEventSchema = z.object({
  eventId: uuidString(),
  eventType: z.literal(PAYMENT_FAILED_EVENT_TYPE),
  eventVersion: z.literal(1),
  occurredAt: z.string().datetime({ offset: true }),
  producer: z.string().min(1),
  sagaId: uuidString().nullish(),
  correlationId: uuidString(),
  causationId: uuidString().nullish(),
  payload: z.object({
    paymentId: uuidString(),
    bookingId: uuidString(),
    code: z.enum(['PAYMENT_DECLINED', 'AMOUNT_MISMATCH', 'PAYMENT_GATEWAY_ERROR']),
    reason: z.string().min(1),
    userId: uuidString().optional()
  }).strict()
}).strict();

export const validatePaymentFailedEvent = (event) => paymentFailedEventSchema.parse(event);

export default paymentFailedEventSchema;
