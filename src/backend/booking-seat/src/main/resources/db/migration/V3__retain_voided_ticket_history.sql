-- Preserve VOIDED tickets for audit while permitting a new active ticket for the released seat.
DROP INDEX IF EXISTS uq_tickets_seat_active;
CREATE UNIQUE INDEX uq_tickets_seat_active ON tickets (seat_id)
    WHERE deleted_at IS NULL AND status <> 'VOIDED';
