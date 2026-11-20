-- One-booking recovery for BookingCreated events omitted by older Booking images.
-- Run with psql -v booking_id=<UUID>; idempotent per Saga. No booking data is changed.
WITH source AS (
    SELECT b.*, gen_random_uuid() AS event_id
    FROM bookings AS b
    WHERE b.id = :'booking_id'::uuid
      AND b.deleted_at IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM booking_outbox_messages AS o
          WHERE o.saga_id = b.saga_id AND o.event_type = 'BookingCreated'
      )
)
INSERT INTO booking_outbox_messages (
    id, message_id, saga_id, event_type, exchange_name, routing_key,
    payload, status, attempt_count, next_attempt_at, created_at
)
SELECT gen_random_uuid(), s.event_id, s.saga_id, 'BookingCreated',
       'aero.saga.events', 'booking.created',
       jsonb_build_object(
           'eventType', 'BookingCreated', 'eventVersion', 1,
           'occurredAt', s.created_at, 'producer', 'booking-seat-service',
           'sagaId', s.saga_id, 'correlationId', s.saga_id,
           'causationId', s.id, 'eventId', s.event_id,
           'payload', jsonb_build_object(
               'bookingId', s.id, 'userId', s.user_id, 'flightId', s.flight_id,
               'sagaId', s.saga_id, 'status', 'PENDING_PAYMENT',
               'amountSnapshot', s.subtotal_amount::text, 'expiresAt', s.expires_at
           )
       )::text,
       'PENDING', 0, now(), now()
FROM source AS s
RETURNING message_id, saga_id, event_type, status;
