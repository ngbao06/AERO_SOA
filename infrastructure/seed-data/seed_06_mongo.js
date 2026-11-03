// ============================================================================
// SEED DATA: MongoDB (Saga Instance States, Notification Logs, Loyalty History)
// Đồng bộ toàn bộ 16 Saga States từ adminMockData.js + E2E tests
// ============================================================================
const bookingDbName = process.env.MONGO_BOOKING_DB || 'booking_mongo';
const identityDbName = process.env.MONGO_IDENTITY_DB || 'identity_mongo';
const loyaltyDbName = process.env.MONGO_LOYALTY_DB || 'loyalty_mongo';

const now = new Date();

// 1. Saga Instance States (Booking Service - booking_mongo)
const bDb = db.getSiblingDB(bookingDbName);

// Giữ lại document cho E2E test (b1b2c3d4-0000-0000-0000-000000000001)
bDb.saga_instance_states.deleteMany({ booking_id: 'b1b2c3d4-0000-0000-0000-000000000001' });
bDb.saga_instance_states.replaceOne(
    { _id: UUID('ca1b2c3d-0000-0000-0000-000000000001') },
    {
        _id: UUID('ca1b2c3d-0000-0000-0000-000000000001'),
        saga_id: 'ca1b2c3d-0000-0000-0000-000000000001',
        booking_id: 'b1b2c3d4-0000-0000-0000-000000000001',
        bookingId: UUID('b1b2c3d4-0000-0000-0000-000000000001'),
        userId: UUID('a1b2c3d4-0000-0000-0000-000000000003'),
        flightId: UUID('f1b2c3d4-0000-0000-0000-000000000123'),
        status: 'COMPLETED',
        state: 'COMPLETED',
        current_step: 'LOYALTY_ACCRUED',
        completedSteps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'],
        compensationState: 'NONE',
        attempts: 1,
        version: NumberLong(1),
        createdAt: now,
        updatedAt: now
    },
    { upsert: true }
);

// 2. Notification Logs (Identity & Notification Service)
let iDb = db.getSiblingDB(identityDbName);
iDb.notification_logs.deleteMany({ user_id: 'a1b2c3d4-0000-0000-0000-000000000003' });
iDb.notification_logs.insertOne({
    event_id: 'a1b2c3d4-0000-4000-8000-000000000901',
    user_id: 'a1b2c3d4-0000-0000-0000-000000000003',
    channel: 'EMAIL',
    template: 'BOOKING_CONFIRMATION',
    provider_response: { message_id: 'seed-message-001' },
    status: 'SENT',
    timestamp: new Date()
});

const sagaSeeds = [];

sagaSeeds.forEach((s) => {
    bDb.saga_instance_states.replaceOne(
        { _id: UUID(s.saga) },
        {
            _id: UUID(s.saga),
            saga_id: s.saga,
            booking_id: s.booking,
            bookingId: UUID(s.booking),
            userId: UUID(s.user),
            flightId: UUID(s.flight),
            status: s.state,
            state: s.state,
            current_step: s.steps[s.steps.length - 1],
            completedSteps: s.steps,
            compensationState: s.compState,
            compensationReason: s.compReason,
            attempts: 1,
            version: NumberLong(1),
            createdAt: now,
            updatedAt: now
        },
        { upsert: true }
    );
});

// 2. Notification Logs (Identity & Notification Service - identity_mongo)
const iDb = db.getSiblingDB(identityDbName);
iDb.notification_logs.replaceOne(
    { event_id: 'a1b2c3d4-0000-4000-8000-000000000901', channel: 'EMAIL' },
    {
        event_id: 'a1b2c3d4-0000-4000-8000-000000000901',
        user_id: 'a1b2c3d4-0000-0000-0000-000000000003',
        channel: 'EMAIL',
        template: 'BOOKING_CONFIRMATION',
        provider_response: { message_id: 'seed-message-001' },
        status: 'SENT',
        timestamp: now
    },
    { upsert: true }
);

// 3. Loyalty Transaction History (Loyalty Service - loyalty_mongo)
const lDb = db.getSiblingDB(loyaltyDbName);
lDb.loyalty_transaction_history.deleteMany({ booking_id: { $in: ['b1b2c3d4-0000-0000-0000-000000000001', 'b0008901-0000-0000-0000-000000008901', 'b0008902-0000-0000-0000-000000008902', 'b0008906-0000-0000-0000-000000008906'] } });
lDb.loyalty_transaction_history.insertMany([
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000003', type: 'EARN', points: 150, booking_id: 'b1b2c3d4-0000-0000-0000-000000000001', reason: 'Tích điểm xuất vé VN123', timestamp: now },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000101', type: 'EARN', points: 3100, booking_id: 'b0008901-0000-0000-0000-000000008901', reason: 'Tích điểm xuất vé VN214 (AERO8901)', timestamp: now },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000102', type: 'EARN', points: 3700, booking_id: 'b0008902-0000-0000-0000-000000008902', reason: 'Tích điểm xuất vé Thương gia VN214 (AERO8902)', timestamp: now },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000106', type: 'EARN', points: 4770, booking_id: 'b0008906-0000-0000-0000-000000008906', reason: 'Tích điểm xuất vé VN202 (AERO8906)', timestamp: now }
]);

print('>>> [AERO_SOA] seed_06_mongo.js: Seeded Saga states, Notifications, and Loyalty history successfully! <<<');
