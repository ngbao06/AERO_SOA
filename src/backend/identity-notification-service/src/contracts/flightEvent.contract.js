import { z } from 'zod';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidString = () => z.string().regex(UUID_REGEX, 'Invalid UUID format');

export const FLIGHT_STATUS_CHANGED_EVENT_TYPE = 'FlightStatusChanged';
export const FLIGHT_DEPARTED_EVENT_TYPE = 'FlightDeparted';
export const FLIGHT_COMPLETED_EVENT_TYPE = 'FlightCompleted';

export const FLIGHT_STATUS_CHANGED_ROUTING_KEY = 'flight.status.changed';
export const FLIGHT_DEPARTED_ROUTING_KEY = 'flight.departed';
export const FLIGHT_COMPLETED_ROUTING_KEY = 'flight.completed';

const baseEnvelope = {
  eventId: uuidString(),
  eventVersion: z.literal(1),
  occurredAt: z.string().datetime({ offset: true }),
  producer: z.string().min(1),
  sagaId: uuidString().nullish(),
  correlationId: uuidString(),
  causationId: uuidString().nullish()
};

const optionalRecipientFields = {
  userId: uuidString().optional(),
  affectedUserIds: z.array(uuidString()).optional()
};

export const flightStatusChangedEventSchema = z.object({
  ...baseEnvelope,
  eventType: z.literal(FLIGHT_STATUS_CHANGED_EVENT_TYPE),
  payload: z.object({
    flightId: uuidString(),
    oldStatus: z.string().min(1),
    newStatus: z.enum(['SCHEDULED', 'DELAYED', 'BOARDING', 'DEPARTED', 'CANCELLED']),
    estimatedDepartureTime: z.string().datetime({ offset: true }).optional(),
    reason: z.string().optional(),
    ...optionalRecipientFields
  }).strict()
}).strict();

export const flightDepartedEventSchema = z.object({
  ...baseEnvelope,
  eventType: z.literal(FLIGHT_DEPARTED_EVENT_TYPE),
  payload: z.object({
    flightId: uuidString(),
    previousStatus: z.enum(['SCHEDULED', 'DELAYED', 'BOARDING']),
    newStatus: z.literal('DEPARTED'),
    ...optionalRecipientFields
  }).strict()
}).strict();

export const flightCompletedEventSchema = z.object({
  ...baseEnvelope,
  eventType: z.literal(FLIGHT_COMPLETED_EVENT_TYPE),
  payload: z.object({
    flightId: uuidString(),
    completedAt: z.string().datetime({ offset: true }),
    ...optionalRecipientFields
  }).strict()
}).strict();

export const flightEventSchema = z.discriminatedUnion('eventType', [
  flightStatusChangedEventSchema,
  flightDepartedEventSchema,
  flightCompletedEventSchema
]);

export const validateFlightEvent = (event) => flightEventSchema.parse(event);

export default flightEventSchema;
