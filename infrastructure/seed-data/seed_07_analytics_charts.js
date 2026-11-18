// ============================================================================
// SEED DATA: Analytics & Reporting Service (MongoDB - reporting_mongo)
// Phục vụ trực tiếp các biểu đồ Dashboard & Báo cáo Đối soát từ adminMockData.js:
//   - daily_revenue (Biểu đồ đường Doanh thu 14 ngày & KPI tổng doanh thu)
//   - route_popularity (Biểu đồ cột Top chặng bay bận rộn & báo cáo theo Tuyến)
//   - flight_occupancy (Tỷ lệ lấp đầy ghế Load Factor toàn đội bay & từng chuyến)
//   - report_snapshots (Snapshots đối soát DAILY / WEEKLY / MONTHLY)
//   - flight_status_updates (Lịch sử biến động trạng thái chuyến bay)
// ============================================================================
const reportingDbName = process.env.MONGO_ANALYTICS_DB || 'reporting_mongo';
const rDb = db.getSiblingDB(reportingDbName);

const now = new Date();
const recentTimestamp = new Date(now.getTime() - 2 * 60 * 1000); // 2 phút trước để luôn nằm trong khoảng [from, to=now]

// 1. DAILY REVENUE (14 ngày doanh thu từ DASHBOARD_ANALYTICS.revenueTimeSeries.DAY)
// Tổng Net Revenue = 14.280.500.000 VNĐ | Tổng Bookings thành công = 1.428
const dailyRevenueSeries = [
    { offsetDays: 13, netRevenue: 775000000,  grossRevenue: 820000000,  bookings: 82 },
    { offsetDays: 12, netRevenue: 815000000,  grossRevenue: 865000000,  bookings: 86 },
    { offsetDays: 11, netRevenue: 860000000,  grossRevenue: 910000000,  bookings: 90 },
    { offsetDays: 10, netRevenue: 985000000,  grossRevenue: 1040000000, bookings: 98 },
    { offsetDays: 9,  netRevenue: 1110000000, grossRevenue: 1180000000, bookings: 110 },
    { offsetDays: 8,  netRevenue: 1055000000, grossRevenue: 1120000000, bookings: 103 },
    { offsetDays: 7,  netRevenue: 890000000,  grossRevenue: 950000000,  bookings: 90 },
    { offsetDays: 6,  netRevenue: 940000000,  grossRevenue: 995000000,  bookings: 94 },
    { offsetDays: 5,  netRevenue: 1005000000, grossRevenue: 1060000000, bookings: 101 },
    { offsetDays: 4,  netRevenue: 1090000000, grossRevenue: 1150000000, bookings: 109 },
    { offsetDays: 3,  netRevenue: 1175000000, grossRevenue: 1240000000, bookings: 118 },
    { offsetDays: 2,  netRevenue: 1245000000, grossRevenue: 1310000000, bookings: 125 },
    { offsetDays: 1,  netRevenue: 1140000000, grossRevenue: 1210000000, bookings: 110 },
    { offsetDays: 0,  netRevenue: 1195000000, grossRevenue: 1270000000, bookings: 112 }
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

// 2. ROUTE POPULARITY (Top 6 chặng bay bận rộn từ DASHBOARD_ANALYTICS.topRoutes)
const topRoutesSeeds = [
    { route_key: 'SGN → HAN', name: 'TP.HCM – Hà Nội',    bookings_count: 412, total_revenue: 4680000000, load_factor: 94.2 },
    { route_key: 'HAN → SGN', name: 'Hà Nội – TP.HCM',    bookings_count: 386, total_revenue: 4320000000, load_factor: 91.5 },
    { route_key: 'SGN → DAD', name: 'TP.HCM – Đà Nẵng',   bookings_count: 264, total_revenue: 2180000000, load_factor: 87.4 },
    { route_key: 'HAN → DAD', name: 'Hà Nội – Đà Nẵng',   bookings_count: 198, total_revenue: 1640000000, load_factor: 83.6 },
    { route_key: 'SGN → PQC', name: 'TP.HCM – Phú Quốc',  bookings_count: 154, total_revenue: 1290000000, load_factor: 79.8 },
    { route_key: 'HAN → CXR', name: 'Hà Nội – Cam Ranh',  bookings_count: 118, total_revenue: 1010000000, load_factor: 76.4 }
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

// 3. FLIGHT OCCUPANCY (36 chuyến bay giả lập -15 ngày -> +15 ngày + chuyến bay E2E tests)
const atDayHour = (dayOffset, hour, minute = 0) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset, hour, minute, 0));
    return d;
};

const flightOccupancySeeds = [
    { flight_id: 'f1b2c3d4-0000-0000-0000-000000000123', sold_seats: 152, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(2, 8, 0) },
    { flight_id: 'f1b2c3d4-0000-0000-0000-000000000124', sold_seats: 140, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(3, 9, 0) },
    { flight_id: 'f1b2c3d4-0000-0000-0000-000000000125', sold_seats: 168, total_seats: 180, status: 'DEPARTED',  departure_time: atDayHour(-1, 8, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000001', sold_seats: 262, total_seats: 274, status: 'BOARDING',  departure_time: atDayHour(0, 14, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000002', sold_seats: 208, total_seats: 230, status: 'DELAYED',   departure_time: atDayHour(0, 15, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000003', sold_seats: 181, total_seats: 196, status: 'SCHEDULED', departure_time: atDayHour(1, 16, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000004', sold_seats: 0,   total_seats: 184, status: 'CANCELLED', departure_time: atDayHour(-12, 16, 40) },
    { flight_id: 'd0000000-0000-0000-0000-000000000005', sold_seats: 292, total_seats: 305, status: 'DEPARTED',  departure_time: atDayHour(-15, 8, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000006', sold_seats: 174, total_seats: 180, status: 'DEPARTED',  departure_time: atDayHour(-10, 9, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000007', sold_seats: 158, total_seats: 170, status: 'DEPARTED',  departure_time: atDayHour(-7, 10, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000008', sold_seats: 186, total_seats: 210, status: 'BOARDING',  departure_time: atDayHour(0, 13, 45) },
    { flight_id: 'd0000000-0000-0000-0000-000000000009', sold_seats: 162, total_seats: 180, status: 'DEPARTED',  departure_time: atDayHour(-5, 17, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000010', sold_seats: 194, total_seats: 220, status: 'DELAYED',   departure_time: atDayHour(1, 18, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000011', sold_seats: 156, total_seats: 184, status: 'SCHEDULED', departure_time: atDayHour(2, 18, 45) },
    { flight_id: 'd0000000-0000-0000-0000-000000000012', sold_seats: 164, total_seats: 196, status: 'SCHEDULED', departure_time: atDayHour(2, 19, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000013', sold_seats: 152, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(3, 20, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000014', sold_seats: 144, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(3, 6, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000015', sold_seats: 168, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(4, 7, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000016', sold_seats: 248, total_seats: 274, status: 'SCHEDULED', departure_time: atDayHour(4, 8, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000017', sold_seats: 142, total_seats: 170, status: 'SCHEDULED', departure_time: atDayHour(5, 8, 45) },
    { flight_id: 'd0000000-0000-0000-0000-000000000018', sold_seats: 175, total_seats: 210, status: 'SCHEDULED', departure_time: atDayHour(5, 9, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000019', sold_seats: 160, total_seats: 184, status: 'SCHEDULED', departure_time: atDayHour(6, 10, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000020', sold_seats: 198, total_seats: 230, status: 'DELAYED',   departure_time: atDayHour(6, 11, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000021', sold_seats: 149, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(7, 12, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000022', sold_seats: 64,  total_seats: 68,  status: 'DELAYED',   departure_time: atDayHour(7, 13, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000023', sold_seats: 155, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(8, 14, 20) },
    { flight_id: 'd0000000-0000-0000-0000-000000000024', sold_seats: 178, total_seats: 196, status: 'SCHEDULED', departure_time: atDayHour(8, 15, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000025', sold_seats: 276, total_seats: 305, status: 'DEPARTED',  departure_time: atDayHour(-3, 16, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000026', sold_seats: 192, total_seats: 220, status: 'SCHEDULED', departure_time: atDayHour(9, 17, 15) },
    { flight_id: 'd0000000-0000-0000-0000-000000000027', sold_seats: 158, total_seats: 184, status: 'SCHEDULED', departure_time: atDayHour(10, 18, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000028', sold_seats: 146, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(10, 18, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000029', sold_seats: 224, total_seats: 253, status: 'SCHEDULED', departure_time: atDayHour(11, 19, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000030', sold_seats: 164, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(12, 20, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000031', sold_seats: 152, total_seats: 180, status: 'SCHEDULED', departure_time: atDayHour(12, 20, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000032', sold_seats: 148, total_seats: 170, status: 'SCHEDULED', departure_time: atDayHour(13, 21, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000033', sold_seats: 241, total_seats: 274, status: 'SCHEDULED', departure_time: atDayHour(13, 21, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000034', sold_seats: 182, total_seats: 210, status: 'SCHEDULED', departure_time: atDayHour(14, 22, 0) },
    { flight_id: 'd0000000-0000-0000-0000-000000000035', sold_seats: 205, total_seats: 230, status: 'SCHEDULED', departure_time: atDayHour(14, 22, 30) },
    { flight_id: 'd0000000-0000-0000-0000-000000000036', sold_seats: 154, total_seats: 184, status: 'SCHEDULED', departure_time: atDayHour(15, 7, 30) }
];

rDb.flight_occupancy.deleteMany({});
flightOccupancySeeds.forEach((fl) => {
    rDb.flight_occupancy.replaceOne(
        { flight_id: fl.flight_id },
        {
            flight_id: fl.flight_id,
            sold_seats: NumberInt(fl.sold_seats),
            total_seats: NumberInt(fl.total_seats),
            status: fl.status,
            departure_time: fl.departure_time,
            updated_at: recentTimestamp
        },
        { upsert: true }
    );
});

// 4. REPORT SNAPSHOTS (DAILY, WEEKLY, MONTHLY từ DASHBOARD_ANALYTICS.snapshots)
rDb.report_snapshots.deleteMany({});
const snapshotRevenues = [
    { offsetDays: 1, revenue: '1140000000', bookings: 136, loadFactor: 0.864 },
    { offsetDays: 2, revenue: '1245000000', bookings: 151, loadFactor: 0.882 },
    { offsetDays: 3, revenue: '1175000000', bookings: 144, loadFactor: 0.859 },
    { offsetDays: 4, revenue: '1090000000', bookings: 129, loadFactor: 0.841 },
    { offsetDays: 5, revenue: '1005000000', bookings: 121, loadFactor: 0.835 },
    { offsetDays: 6, revenue: '940000000',  bookings: 114, loadFactor: 0.818 }
];

snapshotRevenues.forEach((snap) => {
    const start = new Date(now.getTime() - snap.offsetDays * 86400000);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + 86399000);
    const createdAt = new Date(now.getTime() - snap.offsetDays * 3600000); // Nằm trong khoảng [from, to=now]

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

// Thêm WEEKLY & MONTHLY snapshots (tính động theo tháng hiện tại và tháng trước)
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
        data: { revenue: '7680000000', successfulBookings: 767, loadFactor: 0.864 }
    },
    {
        snapshot_type: 'WEEKLY',
        period_start: new Date(now.getTime() - 14 * 86400000),
        period_end: new Date(now.getTime() - 7 * 86400000),
        created_at: new Date(now.getTime() - 3600000),
        data: { revenue: '6600500000', successfulBookings: 661, loadFactor: 0.851 }
    },
    {
        snapshot_type: 'MONTHLY',
        period_start: currentMonthStart,
        period_end: currentMonthEnd,
        created_at: recentTimestamp,
        data: { revenue: '28120000000', successfulBookings: 2840, loadFactor: 0.864 }
    },
    {
        snapshot_type: 'MONTHLY',
        period_start: prevMonthStart,
        period_end: prevMonthEnd,
        created_at: new Date(now.getTime() - 7200000),
        data: { revenue: '22450000000', successfulBookings: 2310, loadFactor: 0.832 }
    }
]);

// 5. FLIGHT STATUS UPDATES
rDb.flight_status_updates.deleteMany({});
rDb.flight_status_updates.insertMany([
    { flight_id: 'f1b2c3d4-0000-0000-0000-000000000125', old_status: 'SCHEDULED', new_status: 'DEPARTED', timestamp: recentTimestamp },
    { flight_id: 'd0000000-0000-0000-0000-000000000002', old_status: 'SCHEDULED', new_status: 'DELAYED', reason: 'Điều tiết lưu lượng không lưu tại Tân Sơn Nhất', timestamp: recentTimestamp },
    { flight_id: 'd0000000-0000-0000-0000-000000000004', old_status: 'SCHEDULED', new_status: 'CANCELLED', reason: 'Ảnh hưởng thời tiết xấu khu vực Nam Trung Bộ', timestamp: recentTimestamp },
    { flight_id: 'd0000000-0000-0000-0000-000000000010', old_status: 'SCHEDULED', new_status: 'DELAYED', reason: 'Tàu bay về trễ từ chặng trước', timestamp: recentTimestamp }
]);

print('>>> [AERO_SOA] seed_07_analytics_charts.js: Seeded Daily Revenue, Route Popularity, Flight Occupancy, and Snapshots successfully! <<<');

