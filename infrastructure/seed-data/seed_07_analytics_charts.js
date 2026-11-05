// Seed rich analytics data for CQRS Read Models and Reports
const reportingDb = db.getSiblingDB(process.env.MONGO_ANALYTICS_DB || 'reporting_mongo');

const now = new Date();

// Clean up existing collections
reportingDb.daily_revenue.deleteMany({});
reportingDb.airline_revenue.deleteMany({});
reportingDb.route_popularity.deleteMany({});
reportingDb.flight_occupancy.deleteMany({});
reportingDb.report_snapshots.deleteMany({});
reportingDb.flight_status_updates.deleteMany({});

const dailyRecords = [];
const airlineRecords = [];
const routeRecords = [];
const snapshotRecords = [];
const occupancyRecords = [];

const airlines = ['VN', 'VJ', 'QH'];
const routes = ['SGN-HAN', 'HAN-DAD', 'SGN-PQC', 'HAN-CXR'];

for (let i = 14; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    const dateStr = d.toISOString().slice(0, 10);

    const vnRev = 45000000 + (i % 5) * 5000000;
    const vjRev = 35000000 + (i % 3) * 4000000;
    const qhRev = 20000000 + (i % 4) * 3000000;
    const totalDayRev = vnRev + vjRev + qhRev;
    const bookingsCount = 25 + (i % 7) * 3;

    dailyRecords.push({
        date: dateStr,
        total_revenue: totalDayRev,
        successful_bookings: bookingsCount,
        sold_seats: bookingsCount * 2,
        total_seats: bookingsCount * 2 + 15
    });

    airlineRecords.push({
        date: dateStr,
        airline_code: 'VN',
        total_revenue: vnRev,
        booking_count: Math.floor(bookingsCount * 0.45)
    });
    airlineRecords.push({
        date: dateStr,
        airline_code: 'VJ',
        total_revenue: vjRev,
        booking_count: Math.floor(bookingsCount * 0.35)
    });
    airlineRecords.push({
        date: dateStr,
        airline_code: 'QH',
        total_revenue: qhRev,
        booking_count: Math.floor(bookingsCount * 0.20)
    });

    routeRecords.push({
        date: dateStr,
        route_key: 'SGN-HAN',
        total_revenue: Math.floor(totalDayRev * 0.5),
        bookings_count: Math.floor(bookingsCount * 0.5),
        booking_count: Math.floor(bookingsCount * 0.5)
    });
    routeRecords.push({
        date: dateStr,
        route_key: 'HAN-DAD',
        total_revenue: Math.floor(totalDayRev * 0.25),
        bookings_count: Math.floor(bookingsCount * 0.25),
        booking_count: Math.floor(bookingsCount * 0.25)
    });
    routeRecords.push({
        date: dateStr,
        route_key: 'SGN-PQC',
        total_revenue: Math.floor(totalDayRev * 0.15),
        bookings_count: Math.floor(bookingsCount * 0.15),
        booking_count: Math.floor(bookingsCount * 0.15)
    });
    routeRecords.push({
        date: dateStr,
        route_key: 'HAN-CXR',
        total_revenue: Math.floor(totalDayRev * 0.10),
        bookings_count: Math.floor(bookingsCount * 0.10),
        booking_count: Math.floor(bookingsCount * 0.10)
    });

    if (i <= 7) {
        const pStart = new Date(d);
        pStart.setUTCHours(0, 0, 0, 0);
        const pEnd = new Date(d);
        pEnd.setUTCHours(23, 59, 59, 999);

        snapshotRecords.push({
            snapshot_type: 'DAILY',
            period_start: pStart,
            period_end: pEnd,
            generated_at: pEnd,
            metrics: {
                total_revenue: totalDayRev,
                successful_bookings: bookingsCount,
                load_factor: 0.82
            }
        });
    }
}

for (let f = 1; f <= 6; f++) {
    const flightDep = new Date(now.getTime() - (f * 2) * 86400000);
    occupancyRecords.push({
        flight_id: f,
        sold_seats: 120 + f * 10,
        total_seats: 160,
        status: 'COMPLETED',
        departure_time: flightDep
    });
}

reportingDb.daily_revenue.insertMany(dailyRecords);
reportingDb.airline_revenue.insertMany(airlineRecords);
reportingDb.route_popularity.insertMany(routeRecords);
reportingDb.report_snapshots.insertMany(snapshotRecords);
reportingDb.flight_occupancy.insertMany(occupancyRecords);

print('Successfully seeded rich analytics reporting data into reporting_mongo:');
print('- Daily Revenue records:', dailyRecords.length);
print('- Airline Revenue records:', airlineRecords.length);
print('- Route Popularity records:', routeRecords.length);
print('- Report Snapshots:', snapshotRecords.length);
print('- Flight Occupancy records:', occupancyRecords.length);
