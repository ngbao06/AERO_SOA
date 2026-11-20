import { z } from 'zod';

export const TICKET_ISSUED_EVENT_TYPE = 'TicketIssued';
export const TICKET_ISSUED_EVENT_VERSION = 1;
export const TICKET_ISSUED_ROUTING_KEY = 'ticket.issued';

// PostgreSQL UUID columns in the established demo dataset include canonical
// UUID-shaped identifiers whose version/variant bits predate RFC 9562. Keep
// strict lexical validation without rejecting identifiers already accepted by
// the owning services and persisted databases.
const persistedUuidSchema = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  'Invalid persisted UUID format'
);

const ticketSchema = z.object({
  ticketId: persistedUuidSchema,
  seatId: persistedUuidSchema,
  pnrCode: z.string().min(1).max(10),
  qrCode: z.string().min(1),
  cabinClass: z.enum(['ECONOMY', 'BUSINESS']).nullish()
}).strict();

export const ticketIssuedEventSchema = z.object({
  eventId: persistedUuidSchema,
  eventType: z.literal(TICKET_ISSUED_EVENT_TYPE),
  eventVersion: z.literal(TICKET_ISSUED_EVENT_VERSION),
  occurredAt: z.string().datetime({ offset: true }),
  producer: z.string().min(1),
  sagaId: persistedUuidSchema,
  correlationId: persistedUuidSchema,
  causationId: persistedUuidSchema.nullish(),
  payload: z.object({
    bookingId: persistedUuidSchema,
    userId: persistedUuidSchema,
    paymentId: persistedUuidSchema,
    tickets: z.array(ticketSchema).min(1)
  }).strict()
}).strict();

export const validateTicketIssuedEvent = (event) => ticketIssuedEventSchema.parse(event);

export default ticketIssuedEventSchema;
