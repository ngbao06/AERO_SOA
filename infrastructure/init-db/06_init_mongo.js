// Init Booking DB
db = db.getSiblingDB('saga_db');
db.createUser({
    user: 'booking_service_user',
    pwd: 'booking_mongo_secret_123',
    roles: [{ role: 'readWrite', db: 'saga_db' }]
});

// Init Loyalty DB
db = db.getSiblingDB('loyalty_db');
db.createUser({
    user: 'loyalty_service_user',
    pwd: 'loyalty_mongo_secret_123',
    roles: [{ role: 'readWrite', db: 'loyalty_db' }]
});

// Init Identity DB
db = db.getSiblingDB('identity_db');
db.createUser({
    user: 'identity_service_user',
    pwd: 'identity_mongo_secret_123',
    roles: [{ role: 'readWrite', db: 'identity_db' }]
});

// Init Analytics DB
db = db.getSiblingDB('reporting_db');
db.createUser({
    user: 'analytics_service_user',
    pwd: 'analytics_mongo_secret_123',
    roles: [{ role: 'readWrite', db: 'reporting_db' }]
});
