// Repair legacy demo Saga rows that were seeded without their seat lock owner.
// The PostgreSQL seed uses booking_id as seats.lock_token for PENDING_PAYMENT rows.
const bookingDbName = process.env.MONGO_BOOKING_DB || 'booking_mongo';
const bookingDb = db.getSiblingDB(bookingDbName);

const missingSagaResult = bookingDb.saga_instance_states.updateOne(
    { _id: UUID('ca1b2c3d-0000-0000-0000-000000000002') },
    {
        $setOnInsert: {
            saga_id: 'ca1b2c3d-0000-0000-0000-000000000002',
            booking_id: 'b1b2c3d4-0000-0000-0000-000000000002',
            bookingId: UUID('b1b2c3d4-0000-0000-0000-000000000002'),
            userId: UUID('a1b2c3d4-0000-0000-0000-000000000003'),
            flightId: UUID('f1b2c3d4-0000-0000-0000-000000000123'),
            status: 'PAYMENT_PENDING',
            state: 'PAYMENT_PENDING',
            seatLockOwner: UUID('b1b2c3d4-0000-0000-0000-000000000002'),
            current_step: 'INITIATE_PAYMENT',
            completedSteps: ['LOCK_SEATS', 'INITIATE_PAYMENT'],
            compensationState: 'NONE',
            attempts: 1,
            version: NumberLong(1),
            createdAt: new Date(),
            updatedAt: new Date()
        }
    },
    { upsert: true }
);

const result = bookingDb.saga_instance_states.updateMany(
    {
        state: 'PAYMENT_PENDING',
        $or: [
            { seatLockOwner: { $exists: false } },
            { seatLockOwner: null }
        ]
    },
    [
        { $set: { seatLockOwner: '$bookingId' } }
    ]
);

printjson({
    migration: 'repair_booking_saga_locks',
    missingSagaUpserted: missingSagaResult.upsertedCount,
    matched: result.matchedCount,
    modified: result.modifiedCount
});
