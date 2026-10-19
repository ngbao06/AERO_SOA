// ============================================================================
// SEED DATA: MongoDB (Logs, Saga States & Analytics)
// ============================================================================
const bookingDbName = process.env.MONGO_BOOKING_DB || 'booking_mongo';
const identityDbName = process.env.MONGO_IDENTITY_DB || 'identity_mongo';
const loyaltyDbName = process.env.MONGO_LOYALTY_DB || 'loyalty_mongo';
const reportingDbName = process.env.MONGO_ANALYTICS_DB || 'reporting_mongo';

// 1. Saga Instance States (Booking Service)
let bDb = db.getSiblingDB(bookingDbName);
bDb.saga_instance_states.deleteMany({ booking_id: 'b1b2c3d4-0000-0000-0000-000000000001' });
bDb.saga_instance_states.insertOne({
    saga_id: 'ca1b2c3d-0000-0000-0000-000000000001',
    booking_id: 'b1b2c3d4-0000-0000-0000-000000000001',
    status: 'COMPLETED',
    current_step: 'LOYALTY_ACCRUED',
    payload: {
        bookingId: 'b1b2c3d4-0000-0000-0000-000000000001',
        userId: 'a1b2c3d4-0000-0000-0000-000000000003',
        amount: 1500000
    },
    created_at: new Date(),
    updated_at: new Date()
});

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

// 3. Loyalty Transaction History (Loyalty Service)
let lDb = db.getSiblingDB(loyaltyDbName);
lDb.loyalty_transaction_history.deleteMany({ user_id: 'a1b2c3d4-0000-0000-0000-000000000003' });
lDb.loyalty_transaction_history.insertOne({
    user_id: 'a1b2c3d4-0000-0000-0000-000000000003',
    type: 'EARN',
    points: 150,
    booking_id: 'b1b2c3d4-0000-0000-0000-000000000001',
    timestamp: new Date()
});

// 4. Flight Status Updates (Reporting / Analytics Service)
let rDb = db.getSiblingDB(reportingDbName);
rDb.flight_status_updates.deleteMany({ flight_id: 'f1b2c3d4-0000-0000-0000-000000000125' });
rDb.flight_status_updates.insertOne({
    flight_id: 'f1b2c3d4-0000-0000-0000-000000000125',
    old_status: 'SCHEDULED',
    new_status: 'DEPARTED',
    timestamp: new Date()
});
