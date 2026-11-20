// Đọc credential và tên database từ biến môi trường container (đồng bộ từ .env qua docker-compose)
const bookingUser = process.env.MONGO_BOOKING_USER || 'booking_service_user';
const bookingPass = process.env.MONGO_BOOKING_PASSWORD || 'booking_mongo_secret_123';
const bookingDb = process.env.MONGO_BOOKING_DB || 'booking_mongo';

const identityUser = process.env.MONGO_IDENTITY_USER || 'identity_service_user';
const identityPass = process.env.MONGO_IDENTITY_PASSWORD || 'identity_mongo_secret_123';
const identityDb = process.env.MONGO_IDENTITY_DB || 'identity_mongo';

const loyaltyUser = process.env.MONGO_LOYALTY_USER || 'loyalty_service_user';
const loyaltyPass = process.env.MONGO_LOYALTY_PASSWORD || 'loyalty_mongo_secret_123';
const loyaltyDb = process.env.MONGO_LOYALTY_DB || 'loyalty_mongo';

const analyticsUser = process.env.MONGO_ANALYTICS_USER || 'analytics_service_user';
const analyticsPass = process.env.MONGO_ANALYTICS_PASSWORD || 'analytics_mongo_secret_123';
const analyticsDb = process.env.MONGO_ANALYTICS_DB || 'reporting_mongo';

const flightUser = process.env.MONGO_FLIGHT_USER || 'flight_service_user';
const flightPass = process.env.MONGO_FLIGHT_PASSWORD || 'flight_mongo_secret_123';
const flightDb = process.env.MONGO_FLIGHT_DB || 'flight_mongo';

// 1. Booking Service
db = db.getSiblingDB(bookingDb);
db.createCollection('saga_instance_states');
db.saga_instance_states.createIndex({ bookingId: 1 }, { name: 'idx_saga_booking_id' });
db.saga_instance_states.createIndex({ state: 1, updatedAt: 1 }, { name: 'idx_saga_state_updated_at' });

// 2. Identity & Notification Service
db = db.getSiblingDB(identityDb);
db.createCollection('notification_logs');
db.notification_logs.createIndex({ "user_id": 1, "timestamp": -1 });
db.notification_logs.createIndex(
    { "event_id": 1, "channel": 1 },
    { unique: true, partialFilterExpression: { "event_id": { $type: "string" } } }
);

db.createCollection('activity_logs');
db.activity_logs.createIndex({ "actor_id": 1, "timestamp": -1 });
db.activity_logs.createIndex({ "target_entity": 1, "target_id": 1, "timestamp": -1 });

db.createCollection('notification_campaigns');
db.notification_campaigns.createIndex({ "campaign_id": 1 }, { unique: true });
db.notification_campaigns.createIndex({ "status": 1, "scheduled_at": 1 });

// 3. Loyalty Service
db = db.getSiblingDB(loyaltyDb);
db.createCollection('loyalty_transaction_history');
db.loyalty_transaction_history.createIndex({ "user_id": 1, "timestamp": -1 });

// 4. Flight Service
db = db.getSiblingDB(flightDb);
db.createCollection('flight_status_updates');
db.flight_status_updates.createIndex({ "flight_id": 1, "timestamp": -1 });

// 5. Analytics & Reporting Service
db = db.getSiblingDB(analyticsDb);

// Khởi tạo người dùng cho từng database trên admin auth DB
const adminDb = db.getSiblingDB('admin');

adminDb.createUser({
    user: bookingUser,
    pwd: bookingPass,
    roles: [{ role: "readWrite", db: bookingDb }]
});

adminDb.createUser({
    user: identityUser,
    pwd: identityPass,
    roles: [{ role: "readWrite", db: identityDb }]
});

adminDb.createUser({
    user: loyaltyUser,
    pwd: loyaltyPass,
    roles: [{ role: "readWrite", db: loyaltyDb }]
});

adminDb.createUser({
    user: analyticsUser,
    pwd: analyticsPass,
    roles: [{ role: "readWrite", db: analyticsDb }]
});

if (flightUser && flightPass) {
    adminDb.createUser({
        user: flightUser,
        pwd: flightPass,
        roles: [{ role: "readWrite", db: flightDb }]
    });
}

print(" >>> [AERO_SOA] MongoDB collections, users and indexes initialized successfully! <<< ");
