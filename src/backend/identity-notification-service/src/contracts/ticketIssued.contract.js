import { z } from 'zod';

export const TICKET_ISSUED_EVENT_TYPE = 'TicketIssued';
export const TICKET_ISSUED_EVENT_VERSION = 1;
export const TICKET_ISSUED_ROUTING_KEY = 'ticket.issued';

const ticketSchema = z.object({
  ticketId: z.string().uuid(),
  seatId: z.string().uuid(),
  pnrCode: z.string().min(1).max(10),
  qrCode: z.string().min(1),
  cabinClass: z.enum(['ECONOMY', 'BUSINESS']).optional()
}).strict();

export const ticketIssuedEventSchema = z.object({
  eventId: z.string().uuid(),
  eventType: z.literal(TICKET_ISSUED_EVENT_TYPE),
  eventVersion: z.literal(TICKET_ISSUED_EVENT_VERSION),
  occurredAt: z.string().datetime({ offset: true }),
  producer: z.string().min(1),
  sagaId: z.string().uuid(),
  correlationId: z.string().uuid(),
  causationId: z.string().uuid().optional(),
  payload: z.object({
    bookingId: z.string().uuid(),
    userId: z.string().uuid(),
    paymentId: z.string().uuid(),
    tickets: z.array(ticketSchema).min(1)
  }).strict()
}).strict();

export const validateTicketIssuedEvent = (event) => ticketIssuedEventSchema.parse(event);

export default ticketIssuedEventSchema;
