// 1. Booking Service
db = db.getSiblingDB('booking_mongo');

db.createCollection('saga_instance_states');
db.saga_instance_states.createIndex({ "booking_id": 1 });
db.saga_instance_states.createIndex({ "status": 1, "updated_at": 1 });

// 2. Identity & Notification Service
db = db.getSiblingDB('identity_mongo');

db.createCollection('notification_logs');
db.notification_logs.createIndex({ "user_id": 1, "timestamp": -1 });

db.createCollection('activity_logs');
db.activity_logs.createIndex({ "actor_id": 1, "timestamp": -1 });
db.activity_logs.createIndex({ "target_entity": 1, "target_id": 1, "timestamp": -1 });

// 3. Loyalty Service
db = db.getSiblingDB('loyalty_mongo');

db.createCollection('loyalty_transaction_history');
db.loyalty_transaction_history.createIndex({ "user_id": 1, "timestamp": -1 });

// 4. Analytics & Reporting Service
db = db.getSiblingDB('reporting_mongo');

db.createCollection('flight_status_updates');
db.flight_status_updates.createIndex({ "flight_id": 1, "timestamp": -1 });

// Đọc credential từ biến môi trường container (đồng bộ từ .env)
const bookingUser = process.env.MONGO_BOOKING_USER || 'booking_service_user';
const bookingPass = process.env.MONGO_BOOKING_PASSWORD || 'booking_mongo_secret_123';

const identityUser = process.env.MONGO_IDENTITY_USER || 'identity_service_user';
const identityPass = process.env.MONGO_IDENTITY_PASSWORD || 'identity_mongo_secret_123';

const loyaltyUser = process.env.MONGO_LOYALTY_USER || 'loyalty_service_user';
const loyaltyPass = process.env.MONGO_LOYALTY_PASSWORD || 'loyalty_mongo_secret_123';

const analyticsUser = process.env.MONGO_ANALYTICS_USER || 'analytics_service_user';
const analyticsPass = process.env.MONGO_ANALYTICS_PASSWORD || 'analytics_mongo_secret_123';

const adminDb = db.getSiblingDB('admin');

adminDb.createUser({
    user: bookingUser,
    pwd: bookingPass,
    roles: [{ role: "readWrite", db: "booking_mongo" }]
});

adminDb.createUser({
    user: identityUser,
    pwd: identityPass,
    roles: [{ role: "readWrite", db: "identity_mongo" }]
});

adminDb.createUser({
    user: loyaltyUser,
    pwd: loyaltyPass,
    roles: [{ role: "readWrite", db: "loyalty_mongo" }]
});

adminDb.createUser({
    user: analyticsUser,
    pwd: analyticsPass,
    roles: [{ role: "readWrite", db: "reporting_mongo" }]
});

print(" >>> [AERO_SOA] MongoDB collections and indexes initialized successfully! <<< ");