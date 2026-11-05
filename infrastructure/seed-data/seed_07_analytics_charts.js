// Minimal reporting seeds using numeric business references.
const reportingDb = db.getSiblingDB(process.env.MONGO_ANALYTICS_DB || 'reporting_mongo');
const now = new Date();
const date = now.toISOString().slice(0, 10);

reportingDb.daily_revenue.deleteMany({});
reportingDb.daily_revenue.insertOne({
    date: date,
    total_revenue: 3500000,
    successful_bookings: 1,
    sold_seats: 1,
    total_seats: 12
});

reportingDb.route_popularity.deleteMany({});
reportingDb.route_popularity.insertOne({
    route_key: 'SGN-HAN',
    bookings_count: 1,
    total_revenue: 3500000,
    updated_at: now
});

reportingDb.flight_occupancy.deleteMany({});
reportingDb.flight_occupancy.insertOne({
    flight_id: 1,
    sold_seats: 1,
    total_seats: 12,
    status: 'SCHEDULED',
    departure_time: new Date(now.getTime() + 86400000)
});

reportingDb.flight_status_updates.deleteMany({});
