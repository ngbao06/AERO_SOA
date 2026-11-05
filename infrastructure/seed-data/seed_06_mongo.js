// Minimal document seeds. Business references are numeric; distributed IDs use short prefixed hex strings.
const now = new Date();

const bookingDb = db.getSiblingDB(process.env.MONGO_BOOKING_DB || 'booking_mongo');
bookingDb.saga_instance_states.deleteMany({});
bookingDb.saga_instance_states.insertOne({
    saga_id: 'SGA-A1B2C3D4',
    booking_id: 1,
    user_id: 3,
    flight_id: 1,
    current_step: 'COMPLETED',
    status: 'COMPLETED',
    created_at: now,
    updated_at: now
});

const identityDb = db.getSiblingDB(process.env.MONGO_IDENTITY_DB || 'identity_mongo');
identityDb.notification_logs.deleteMany({});
identityDb.notification_logs.insertOne({
    event_id: 'EVT-E5F6A7B8',
    user_id: 3,
    channel: 'EMAIL',
    status: 'SENT',
    subject: 'AERO_SOA demo',
    created_at: now
});

const loyaltyDb = db.getSiblingDB(process.env.MONGO_LOYALTY_DB || 'loyalty_mongo');
loyaltyDb.loyalty_transaction_history.deleteMany({});
loyaltyDb.loyalty_transaction_history.insertOne({
    user_id: 3,
    booking_id: 1,
    type: 'EARN',
    points: 150,
    reason: 'Tích điểm vé demo VN201',
    timestamp: now
});
