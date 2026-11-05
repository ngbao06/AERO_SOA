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
    subject: 'AERO_SOA Demo',
    created_at: now
});

const loyaltyDb = db.getSiblingDB(process.env.MONGO_LOYALTY_DB || 'loyalty_mongo');
loyaltyDb.loyalty_transaction_history.deleteMany({});
loyaltyDb.loyalty_transaction_history.insertMany([
    {
        user_id: 3,
        booking_id: 1,
        type: 'EARN',
        points: 350,
        reason: 'Tích lũy vé chuyến bay VN201',
        timestamp: now
    },
    {
        user_id: 5,
        booking_id: 3,
        type: 'EARN',
        points: 150,
        reason: 'Tích lũy vé chuyến bay VN202',
        timestamp: now
    },
    {
        user_id: 3,
        booking_id: 4,
        type: 'EARN',
        points: 260,
        reason: 'Tích lũy vé chuyến bay VJ134',
        timestamp: now
    },
    {
        user_id: 4,
        booking_id: 5,
        type: 'EARN',
        points: 290,
        reason: 'Tích lũy vé chuyến bay QH152',
        timestamp: now
    },
    {
        user_id: 4,
        booking_id: 2,
        type: 'REDEEM',
        points: -100,
        reason: 'Đổi mã giảm giá VIPGOLD15',
        timestamp: now
    },
    {
        user_id: 5,
        booking_id: 6,
        type: 'RESTORE',
        points: 100,
        reason: 'Hoàn trả điểm thưởng do hủy vé',
        timestamp: now
    }
]);
