// ============================================================================
// SEED DATA: Analytics & Reporting Service (MongoDB - reporting_mongo)
// Cập nhật dữ liệu +/- 7 ngày tại thời điểm hiện tại & đồng bộ toàn bộ 4,840 chuyến bay:
//   - daily_revenue (Doanh thu 8 ngày: -7 ngày -> hôm nay)
//   - route_popularity (Top chặng bay nội địa & quốc tế bận rộn)
//   - flight_occupancy (Toàn bộ 4,840 chuyến bay với đúng max_seats 68 - 360)
//   - report_snapshots (Snapshots DAILY / WEEKLY / MONTHLY)
//   - flight_status_updates (Biến động trạng thái chuyến bay)
// ============================================================================
const crypto = require('crypto');

const reportingDbName = process.env.MONGO_ANALYTICS_DB || 'reporting_mongo';
const rDb = db.getSiblingDB(reportingDbName);

const now = new Date();
const recentTimestamp = new Date(now.getTime() - 2 * 60 * 1000);
const todayUtcStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));

const atDayHour = (dayOffset, hour, minute = 0) => {
    return new Date(todayUtcStart.getTime() + dayOffset * 86400000 + hour * 3600000 + minute * 60000);
};

const md5Uuid = (input) => {
    const h = crypto.createHash('md5').update(input).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
};

// 1. DAILY REVENUE (-7 ngày -> hôm nay)
const dailyRevenueSeries = [
    { offsetDays: 7, netRevenue: 1120000000, grossRevenue: 1190000000, bookings: 114 },
    { offsetDays: 6, netRevenue: 1185000000, grossRevenue: 1255000000, bookings: 121 },
    { offsetDays: 5, netRevenue: 1260000000, grossRevenue: 1335000000, bookings: 129 },
    { offsetDays: 4, netRevenue: 1345000000, grossRevenue: 1420000000, bookings: 136 },
    { offsetDays: 3, netRevenue: 1480000000, grossRevenue: 1565000000, bookings: 149 },
    { offsetDays: 2, netRevenue: 1590000000, grossRevenue: 1680000000, bookings: 162 },
    { offsetDays: 1, netRevenue: 1430000000, grossRevenue: 1515000000, bookings: 144 },
    { offsetDays: 0, netRevenue: 1525000000, grossRevenue: 1615000000, bookings: 155 }
];

rDb.daily_revenue.deleteMany({});
dailyRevenueSeries.forEach((item) => {
    const d = new Date(now.getTime() - item.offsetDays * 86400000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;

    rDb.daily_revenue.replaceOne(
        { date: dateStr },
        {
            date: dateStr,
            total_revenue: Number(item.netRevenue),
            gross_revenue: Number(item.grossRevenue),
            successful_bookings: NumberInt(item.bookings),
            updated_at: recentTimestamp
        },
        { upsert: true }
    );
});

// 2. ROUTE POPULARITY (Top chặng bay nội địa & quốc tế)
const topRoutesSeeds = [
    { route_key: 'SGN-HAN', name: 'TP.HCM – Hà Nội',       bookings_count: 520, total_revenue: 5840000000, load_factor: 94.2 },
    { route_key: 'HAN-SGN', name: 'Hà Nội – TP.HCM',       bookings_count: 498, total_revenue: 5560000000, load_factor: 92.6 },
    { route_key: 'SGN-DAD', name: 'TP.HCM – Đà Nẵng',      bookings_count: 312, total_revenue: 2640000000, load_factor: 87.9 },
    { route_key: 'HAN-DAD', name: 'Hà Nội – Đà Nẵng',      bookings_count: 248, total_revenue: 2110000000, load_factor: 84.5 },
    { route_key: 'SGN-ICN', name: 'TP.HCM – Seoul (ICN)',  bookings_count: 196, total_revenue: 3420000000, load_factor: 89.1 },
    { route_key: 'SGN-SIN', name: 'TP.HCM – Singapore',    bookings_count: 184, total_revenue: 2380000000, load_factor: 86.3 },
    { route_key: 'SGN-PQC', name: 'TP.HCM – Phú Quốc',     bookings_count: 175, total_revenue: 1490000000, load_factor: 81.4 },
    { route_key: 'HAN-CXR', name: 'Hà Nội – Cam Ranh',     bookings_count: 142, total_revenue: 1240000000, load_factor: 78.9 }
];

rDb.route_popularity.deleteMany({});
topRoutesSeeds.forEach((r) => {
    rDb.route_popularity.replaceOne(
        { route_key: r.route_key },
        {
            route_key: r.route_key,
            name: r.name,
            bookings_count: NumberInt(r.bookings_count),
            total_revenue: Number(r.total_revenue),
            load_factor: Number(r.load_factor),
            updated_at: recentTimestamp
        },
        { upsert: true }
    );
});

// 3. FLIGHT OCCUPANCY (Đồng bộ toàn bộ 4 E2E + 36 catalog + 4,800 generated flights)
const occupancyDocs = [
    { flight_id: 'f1b2c3d4-0000-0000-0000-000000000123', sold_seats: 19,  total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(2, 8, 0) },
    { flight_id: 'f1b2c3d4-0000-0000-0000-000000000124', sold_seats: 24,  total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(3, 9, 0) },
    { flight_id: 'f1b2c3d4-0000-0000-0000-000000000125', sold_seats: 144, total_seats: 180, status: 'DEPARTED',  departure_time: atDayHour(-1, 8, 0) },
    { flight_id: '4f66e925-466a-486c-b85c-827747cd24e2', sold_seats: 59,  total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(1, 6, 0) },

    { flight_id: 'd0000000-0000-0000-0000-000000000001', sold_seats: 246, total_seats: 274, status: 'BOARDING',  departure_time: atDayHour(0, 14, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000002', sold_seats: 188, total_seats: 230, status: 'DELAYED',   departure_time: atDayHour(0, 15, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000003', sold_seats: 148, total_seats: 196, status: 'SCHEDULED', departure_time: atDayHour(1, 16, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000004', sold_seats: 0,   total_seats: 184, status: 'CANCELLED', departure_time: atDayHour(-6, 16, 40) },
    { flight_id: 'd0000000-0000-0000-0000-000000000005', sold_seats: 258, total_seats: 305, status: 'DEPARTED',  departure_time: atDayHour(-7, 8, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000006', sold_seats: 144, total_seats: 180, status: 'DEPARTED',  departure_time: atDayHour(-5, 9, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000007', sold_seats: 136, total_seats: 170, status: 'DEPARTED',  departure_time: atDayHour(-4, 10, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000008', sold_seats: 174, total_seats: 210, status: 'BOARDING',  departure_time: atDayHour(0, 13, 45) },
    { flight_id: 'd0000000-0000-0000-0000-000000000009', sold_seats: 142, total_seats: 180, status: 'DEPARTED',  departure_time: atDayHour(-3, 17, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000010', sold_seats: 162, total_seats: 220, status: 'DELAYED',   departure_time: atDayHour(1, 18, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000011', sold_seats: 124, total_seats: 184, status: 'SCHEDULED', departure_time: atDayHour(1, 18, 45) },
    { flight_id: 'd0000000-0000-0000-0000-000000000012', sold_seats: 138, total_seats: 196, status: 'SCHEDULED', departure_time: atDayHour(2, 19, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000013', sold_seats: 126, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(2, 20, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000014', sold_seats: 118, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(2, 6, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000015', sold_seats: 132, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(2, 7, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000016', sold_seats: 192, total_seats: 274, status: 'SCHEDULED', departure_time: atDayHour(3, 8, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000017', sold_seats: 118, total_seats: 170, status: 'SCHEDULED', departure_time: atDayHour(3, 8, 45) },
    { flight_id: 'd0000000-0000-0000-0000-000000000018', sold_seats: 140, total_seats: 210, status: 'SCHEDULED', departure_time: atDayHour(3, 9, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000019', sold_seats: 122, total_seats: 184, status: 'SCHEDULED', departure_time: atDayHour(4, 10, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000020', sold_seats: 154, total_seats: 230, status: 'DELAYED',   departure_time: atDayHour(4, 11, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000021', sold_seats: 119, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(4, 12, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000022', sold_seats: 48,  total_seats: 68,  status: 'DELAYED',   departure_time: atDayHour(5, 13, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000023', sold_seats: 112, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(5, 14, 20) },
    { flight_id: 'd0000000-0000-0000-0000-000000000024', sold_seats: 128, total_seats: 196, status: 'SCHEDULED', departure_time: atDayHour(5, 15, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000025', sold_seats: 248, total_seats: 305, status: 'DEPARTED',  departure_time: atDayHour(-2, 16, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000026', sold_seats: 146, total_seats: 220, status: 'SCHEDULED', departure_time: atDayHour(5, 17, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000027', sold_seats: 116, total_seats: 184, status: 'SCHEDULED', departure_time: atDayHour(6, 18, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000028', sold_seats: 110, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(6, 18, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000029', sold_seats: 178, total_seats: 253, status: 'SCHEDULED', departure_time: atDayHour(6, 19, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000030', sold_seats: 108, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(6, 20, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000031', sold_seats: 114, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(6, 20, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000032', sold_seats: 96,  total_seats: 170, status: 'SCHEDULED', departure_time: atDayHour(7, 8, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000033', sold_seats: 168, total_seats: 274, status: 'SCHEDULED', departure_time: atDayHour(7, 11, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000034', sold_seats: 124, total_seats: 210, status: 'SCHEDULED', departure_time: atDayHour(7, 15, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000035', sold_seats: 138, total_seats: 230, status: 'SCHEDULED', departure_time: atDayHour(7, 18, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000036', sold_seats: 102, total_seats: 184, status: 'SCHEDULED', departure_time: atDayHour(7, 7, 30) }
];

const airlinePlanes = [
    { idx: 1, code: 'VN', seats: [180, 180, 274, 305, 184, 180, 360, 150] },
    { idx: 2, code: 'VJ', seats: [180, 230, 180, 220, 360, 180] },
    { idx: 3, code: 'QH', seats: [196, 170, 294, 118, 216] },
    { idx: 4, code: 'VU', seats: [210, 210, 180, 240] },
    { idx: 5, code: 'BL', seats: [180, 180, 220, 150] },
    { idx: 6, code: '0V', seats: [68,  68,  72,  120] },
    { idx: 7, code: 'SQ', seats: [253, 305, 337, 154] },
    { idx: 8, code: 'KE', seats: [277, 360, 184, 272] }
];

const slotMinutes = [
    60, 255, 510, 795, 1140,
    30, 225, 450, 765, 1110,
    15, 80, 130, 175, 210,
    280, 325, 370, 415, 465,
    500, 550, 595, 640, 685,
    735, 785, 830, 875, 920,
    965, 1010, 1055, 1095, 1150,
    1195, 1240, 1285, 1330, 1375
];

const nowMs = now.getTime();
for (const al of airlinePlanes) {
    for (let dayOffset = -7; dayOffset <= 7; dayOffset++) {
        for (let slotNo = 1; slotNo <= 40; slotNo++) {
            const planeIdx = (slotNo + dayOffset + 7 + al.idx) % al.seats.length;
            const totalSeats = al.seats[planeIdx];
            const minuteOfDay = slotMinutes[slotNo - 1] + (al.idx - 1) * 5;
            const depTime = new Date(todayUtcStart.getTime() + dayOffset * 86400000 + minuteOfDay * 60000);
            const depMs = depTime.getTime();
            const isPast = depMs <= nowMs - 45 * 60000;
            const isBoarding = !isPast && depMs <= nowMs;
            const mod23 = (slotNo + dayOffset + 7 + al.idx) % 23 === 0;
            const mod11 = (slotNo + dayOffset + 7 + al.idx) % 11 === 0;

            let status;
            if (isPast) status = mod23 ? 'CANCELLED' : 'DEPARTED';
            else if (isBoarding) status = mod23 ? 'CANCELLED' : 'BOARDING';
            else if (slotNo > 10 && mod23) status = 'CANCELLED';
            else if (mod11) status = 'DELAYED';
            else status = 'SCHEDULED';

            const seedHash = al.idx * 97 + (dayOffset + 7) * 31 + slotNo * 13;
            let soldSeats = 0;
            if (status !== 'CANCELLED') {
                const ratio = isPast ? 0.76 : (0.15 + (seedHash % 32) / 100);
                soldSeats = Math.max(1, Math.min(totalSeats - 2, Math.round(totalSeats * ratio)));
            }

            occupancyDocs.push({
                flight_id: md5Uuid(`aero-flight-${al.code}-d${dayOffset}-s${slotNo}`),
                sold_seats: NumberInt(soldSeats),
                total_seats: NumberInt(totalSeats),
                status,
                departure_time: depTime
            });
        }
    }
}

rDb.flight_occupancy.deleteMany({});
rDb.flight_occupancy.insertMany(
    occupancyDocs.map((fl) => ({
        flight_id: fl.flight_id,
        sold_seats: NumberInt(fl.sold_seats),
        total_seats: NumberInt(fl.total_seats),
        status: fl.status,
        departure_time: fl.departure_time,
        updated_at: recentTimestamp
    }))
);

// 4. REPORT SNAPSHOTS (DAILY / WEEKLY / MONTHLY trong +/- 7 ngày)
rDb.report_snapshots.deleteMany({});
const snapshotRevenues = [
    { offsetDays: 1, revenue: '1430000000', bookings: 144, loadFactor: 0.854 },
    { offsetDays: 2, revenue: '1590000000', bookings: 162, loadFactor: 0.878 },
    { offsetDays: 3, revenue: '1480000000', bookings: 149, loadFactor: 0.861 },
    { offsetDays: 4, revenue: '1345000000', bookings: 136, loadFactor: 0.842 },
    { offsetDays: 5, revenue: '1260000000', bookings: 129, loadFactor: 0.829 },
    { offsetDays: 6, revenue: '1185000000', bookings: 121, loadFactor: 0.816 },
    { offsetDays: 7, revenue: '1120000000', bookings: 114, loadFactor: 0.804 }
];

snapshotRevenues.forEach((snap) => {
    const start = new Date(now.getTime() - snap.offsetDays * 86400000);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + 86399000);
    const createdAt = new Date(now.getTime() - snap.offsetDays * 3600000);

    rDb.report_snapshots.insertOne({
        snapshot_type: 'DAILY',
        period_start: start,
        period_end: end,
        created_at: createdAt,
        data: {
            revenue: snap.revenue,
            successfulBookings: snap.bookings,
            loadFactor: snap.loadFactor
        }
    });
});

const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
const currentMonthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));
const prevMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0));
const prevMonthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59));

rDb.report_snapshots.insertMany([
    {
        snapshot_type: 'WEEKLY',
        period_start: new Date(now.getTime() - 7 * 86400000),
        period_end: now,
        created_at: recentTimestamp,
        data: { totalRevenue: '10935000000.00', successfulBookings: 1110, loadFactor: 0.858 }
    },
    {
        snapshot_type: 'MONTHLY',
        period_start: currentMonthStart,
        period_end: currentMonthEnd,
        created_at: recentTimestamp,
        data: { totalRevenue: '28120000000.00', successfulBookings: 2840, loadFactor: 0.864 }
    },
    {
        snapshot_type: 'MONTHLY',
        period_start: prevMonthStart,
        period_end: prevMonthEnd,
        created_at: new Date(now.getTime() - 3600000),
        data: { totalRevenue: '22450000000.00', successfulBookings: 2310, loadFactor: 0.832 }
    }
]);

// 5. FLIGHT STATUS UPDATES (Flight Service - flight_mongo)
const flightDbName = process.env.MONGO_FLIGHT_DB || 'flight_mongo';
const fDb = db.getSiblingDB(flightDbName);
fDb.flight_status_updates.deleteMany({});
fDb.flight_status_updates.insertMany([
    { flight_id: 'f1b2c3d4-0000-0000-0000-000000000125', old_status: 'SCHEDULED', new_status: 'DEPARTED',  timestamp: recentTimestamp },
    { flight_id: 'd0000000-0000-0000-0000-000000000002', old_status: 'SCHEDULED', new_status: 'DELAYED',   reason: 'Điều tiết lưu lượng không lưu tại Tân Sơn Nhất', timestamp: recentTimestamp },
    { flight_id: 'd0000000-0000-0000-0000-000000000004', old_status: 'SCHEDULED', new_status: 'CANCELLED', reason: 'Ảnh hưởng thời tiết xấu khu vực Nam Trung Bộ', timestamp: recentTimestamp },
    { flight_id: 'd0000000-0000-0000-0000-000000000010', old_status: 'SCHEDULED', new_status: 'DELAYED',   reason: 'Tàu bay về trễ từ chặng trước', timestamp: recentTimestamp },
    { flight_id: 'd0000000-0000-0000-0000-000000000020', old_status: 'SCHEDULED', new_status: 'DELAYED',   reason: 'Kiểm tra kỹ thuật trước giờ cất cánh tại Đà Nẵng', timestamp: recentTimestamp },
    { flight_id: 'd0000000-0000-0000-0000-000000000022', old_status: 'SCHEDULED', new_status: 'DELAYED',   reason: 'Gió giật mạnh tại khu vực sân bay Côn Đảo', timestamp: recentTimestamp }
]);

print(`>>> [AERO_SOA] seed_07_analytics_charts.js: Seeded ${occupancyDocs.length} flight occupancies, revenue, routes & snapshots (+/- 7 days) successfully! <<<`);
