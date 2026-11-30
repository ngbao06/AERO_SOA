-- Repair the legacy VN123 pending-payment fixture. Its seat lock used an
-- unrelated token and the corresponding locked ticket was never seeded.
UPDATE seats AS seat
SET lock_token = booking.id,
    locked_until = booking.expires_at,
    updated_at = NOW()
FROM bookings AS booking
WHERE booking.id = 'b1b2c3d4-0000-0000-0000-000000000002'::uuid
  AND booking.status = 'PENDING_PAYMENT'
  AND seat.id = 'e1b2c3d4-0000-0000-0000-00000000016a'::uuid
  AND seat.status = 'LOCKED';

INSERT INTO tickets (
    id,
    booking_id,
    seat_id,
    pnr_code,
    status,
    cabin_class,
    passenger_full_name,
    passenger_identity_document,
    issued_at,
    created_at,
    updated_at
)
SELECT
    'cc1b2c3d-0000-0000-0000-000000000002'::uuid,
    booking.id,
    seat.id,
    'VN123PAY2',
    'LOCKED'::ticket_status,
    seat.cabin_class,
    'Pending Passenger',
    'enc:id:00123456780',
    NULL,
    booking.created_at,
    NOW()
FROM bookings AS booking
JOIN seats AS seat
  ON seat.id = 'e1b2c3d4-0000-0000-0000-00000000016a'::uuid
WHERE booking.id = 'b1b2c3d4-0000-0000-0000-000000000002'::uuid
  AND booking.status = 'PENDING_PAYMENT'
  AND NOT EXISTS (
      SELECT 1
      FROM tickets AS ticket
      WHERE ticket.booking_id = booking.id
        AND ticket.deleted_at IS NULL
  );
