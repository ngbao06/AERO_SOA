// ============================================================================
// SEED DATA: MongoDB (Saga Instance States, Notification Logs, Loyalty History)
// Đồng bộ toàn bộ 30 Saga States, Notifications và Loyalty History (+/- 7 ngày)
// ============================================================================
const crypto = require('crypto');

const bookingDbName = process.env.MONGO_BOOKING_DB || 'booking_mongo';
const identityDbName = process.env.MONGO_IDENTITY_DB || 'identity_mongo';
const loyaltyDbName = process.env.MONGO_LOYALTY_DB || 'loyalty_mongo';

const now = new Date();
const daysAgo = (days) => new Date(now.getTime() - days * 86400000);
const hoursAgo = (hours) => new Date(now.getTime() - hours * 3600000);
const minsAgo = (mins) => new Date(now.getTime() - mins * 60000);

const md5Uuid = (input) => {
    const h = crypto.createHash('md5').update(input).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
};

const keD2S36FlightId = md5Uuid('aero-flight-KE-d2-s36');

// 1. Saga Instance States (Booking Service - booking_mongo)
const bDb = db.getSiblingDB(bookingDbName);

bDb.saga_instance_states.deleteMany({ booking_id: 'b1b2c3d4-0000-0000-0000-000000000001' });
bDb.saga_instance_states.replaceOne(
    { _id: UUID('ca1b2c3d-0000-0000-0000-000000000001') },
    {
        _id: UUID('ca1b2c3d-0000-0000-0000-000000000001'),
        saga_id: 'ca1b2c3d-0000-0000-0000-000000000001',
        booking_id: 'b1b2c3d4-0000-0000-0000-000000000001',
        bookingId: UUID('b1b2c3d4-0000-0000-0000-000000000001'),
        userId: UUID('a1b2c3d4-0000-0000-0000-000000000003'),
        flightId: UUID('f1b2c3d4-0000-0000-0000-000000000123'),
        status: 'COMPLETED',
        state: 'COMPLETED',
        current_step: 'LOYALTY_ACCRUED',
        completedSteps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'],
        compensationState: 'NONE',
        attempts: 1,
        version: NumberLong(1),
        createdAt: hoursAgo(1),
        updatedAt: now
    },
    { upsert: true }
);

bDb.saga_instance_states.replaceOne(
    { _id: UUID('ca1b2c3d-0000-0000-0000-000000000002') },
    {
        _id: UUID('ca1b2c3d-0000-0000-0000-000000000002'),
        saga_id: 'ca1b2c3d-0000-0000-0000-000000000002',
        booking_id: 'b1b2c3d4-0000-0000-0000-000000000002',
        bookingId: UUID('b1b2c3d4-0000-0000-0000-000000000002'),
        userId: UUID('a1b2c3d4-0000-0000-0000-000000000003'),
        flightId: UUID('f1b2c3d4-0000-0000-0000-000000000123'),
        status: 'PAYMENT_PENDING',
        state: 'PAYMENT_PENDING',
        seatLockOwner: UUID('b1b2c3d4-0000-0000-0000-000000000002'),
        current_step: 'INITIATE_PAYMENT',
        completedSteps: ['LOCK_SEATS', 'INITIATE_PAYMENT'],
        compensationState: 'NONE',
        attempts: 1,
        version: NumberLong(1),
        createdAt: minsAgo(5),
        updatedAt: now
    },
    { upsert: true }
);

const sagaSeeds = [
    { saga: 'ca008901-0000-0000-0000-000000008901', booking: 'b0008901-0000-0000-0000-000000008901', user: 'a1b2c3d4-0000-0000-0000-000000000101', flight: 'd0000000-0000-0000-0000-000000000001', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE',      compReason: null, at: daysAgo(7) },
    { saga: 'ca008902-0000-0000-0000-000000008902', booking: 'b0008902-0000-0000-0000-000000008902', user: 'a1b2c3d4-0000-0000-0000-000000000102', flight: 'd0000000-0000-0000-0000-000000000001', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE',      compReason: null, at: daysAgo(7) },
    { saga: 'ca008903-0000-0000-0000-000000008903', booking: 'b0008903-0000-0000-0000-000000008903', user: 'a1b2c3d4-0000-0000-0000-000000000103', flight: 'd0000000-0000-0000-0000-000000000002', state: 'PAYMENT_PENDING', steps: ['LOCK_SEATS', 'INITIATE_PAYMENT'], compState: 'NONE', compReason: null, at: minsAgo(10) },
    { saga: 'ca008904-0000-0000-0000-000000008904', booking: 'b0008904-0000-0000-0000-000000008904', user: 'a1b2c3d4-0000-0000-0000-000000000104', flight: 'd0000000-0000-0000-0000-000000000003', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(6) },
    { saga: 'ca008905-0000-0000-0000-000000008905', booking: 'b0008905-0000-0000-0000-000000008905', user: 'a1b2c3d4-0000-0000-0000-000000000105', flight: 'd0000000-0000-0000-0000-000000000004', state: 'COMPENSATED',     steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'REFUND_PAYMENT', 'RESTORE_VOUCHER', 'RELEASE_SEAT_LOCKS'], compState: 'COMPLETED', compReason: 'Chuyến bay VN159 bị hủy do thời tiết xấu', at: daysAgo(6) },
    { saga: 'ca008906-0000-0000-0000-000000008906', booking: 'b0008906-0000-0000-0000-000000008906', user: 'a1b2c3d4-0000-0000-0000-000000000106', flight: 'd0000000-0000-0000-0000-000000000005', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(7) },
    { saga: 'ca008907-0000-0000-0000-000000008907', booking: 'b0008907-0000-0000-0000-000000008907', user: 'a1b2c3d4-0000-0000-0000-000000000107', flight: 'd0000000-0000-0000-0000-000000000006', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(5) },
    { saga: 'ca008908-0000-0000-0000-000000008908', booking: 'b0008908-0000-0000-0000-000000008908', user: 'a1b2c3d4-0000-0000-0000-000000000108', flight: 'd0000000-0000-0000-0000-000000000008', state: 'PAYMENT_PENDING', steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT'], compState: 'NONE', compReason: null, at: minsAgo(8) },
    { saga: 'ca008909-0000-0000-0000-000000008909', booking: 'b0008909-0000-0000-0000-000000008909', user: 'a1b2c3d4-0000-0000-0000-000000000109', flight: 'd0000000-0000-0000-0000-000000000009', state: 'COMPENSATED',     steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CANCEL_PAYMENT', 'RELEASE_SEAT_LOCKS'], compState: 'COMPLETED', compReason: 'Hết thời gian giữ chỗ 5 phút', at: daysAgo(4) },
    { saga: 'ca008910-0000-0000-0000-000000008910', booking: 'b0008910-0000-0000-0000-000000008910', user: 'a1b2c3d4-0000-0000-0000-000000000110', flight: 'd0000000-0000-0000-0000-000000000010', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(5) },
    { saga: 'ca008911-0000-0000-0000-000000008911', booking: 'b0008911-0000-0000-0000-000000008911', user: 'a1b2c3d4-0000-0000-0000-000000000111', flight: 'd0000000-0000-0000-0000-000000000011', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(4) },
    { saga: 'ca008912-0000-0000-0000-000000008912', booking: 'b0008912-0000-0000-0000-000000008912', user: 'a1b2c3d4-0000-0000-0000-000000000112', flight: 'd0000000-0000-0000-0000-000000000012', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(3) },
    { saga: 'ca008913-0000-0000-0000-000000008913', booking: 'b0008913-0000-0000-0000-000000008913', user: 'a1b2c3d4-0000-0000-0000-000000000114', flight: 'd0000000-0000-0000-0000-000000000016', state: 'PAYMENT_PENDING', steps: ['LOCK_SEATS', 'INITIATE_PAYMENT'], compState: 'NONE', compReason: null, at: minsAgo(5) },
    { saga: 'ca008914-0000-0000-0000-000000008914', booking: 'b0008914-0000-0000-0000-000000008914', user: 'a1b2c3d4-0000-0000-0000-000000000116', flight: 'd0000000-0000-0000-0000-000000000017', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(2) },
    { saga: 'ca008915-0000-0000-0000-000000008915', booking: 'b0008915-0000-0000-0000-000000008915', user: 'a1b2c3d4-0000-0000-0000-000000000118', flight: 'd0000000-0000-0000-0000-000000000029', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(1) },
    { saga: 'ca008916-0000-0000-0000-000000008916', booking: 'b0008916-0000-0000-0000-000000008916', user: 'a1b2c3d4-0000-0000-0000-000000000120', flight: 'd0000000-0000-0000-0000-000000000025', state: 'COMPENSATED',     steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'REFUND_PAYMENT', 'RESTORE_VOUCHER', 'RELEASE_SEAT_LOCKS'], compState: 'COMPLETED', compReason: 'Khách hàng yêu cầu hủy vé và hoàn tiền qua Saga', at: daysAgo(2) },
    { saga: 'ca008917-0000-0000-0000-000000008917', booking: 'b0008917-0000-0000-0000-000000008917', user: 'a1b2c3d4-0000-0000-0000-000000000121', flight: 'd0000000-0000-0000-0000-000000000013', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(6) },
    { saga: 'ca008918-0000-0000-0000-000000008918', booking: 'b0008918-0000-0000-0000-000000008918', user: 'a1b2c3d4-0000-0000-0000-000000000122', flight: 'd0000000-0000-0000-0000-000000000014', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(5) },
    { saga: 'ca008919-0000-0000-0000-000000008919', booking: 'b0008919-0000-0000-0000-000000008919', user: 'a1b2c3d4-0000-0000-0000-000000000123', flight: 'd0000000-0000-0000-0000-000000000015', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(5) },
    { saga: 'ca008920-0000-0000-0000-000000008920', booking: 'b0008920-0000-0000-0000-000000008920', user: 'a1b2c3d4-0000-0000-0000-000000000124', flight: 'd0000000-0000-0000-0000-000000000018', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(4) },
    { saga: 'ca008921-0000-0000-0000-000000008921', booking: 'b0008921-0000-0000-0000-000000008921', user: 'a1b2c3d4-0000-0000-0000-000000000125', flight: 'd0000000-0000-0000-0000-000000000019', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(4) },
    { saga: 'ca008922-0000-0000-0000-000000008922', booking: 'b0008922-0000-0000-0000-000000008922', user: 'a1b2c3d4-0000-0000-0000-000000000126', flight: 'd0000000-0000-0000-0000-000000000020', state: 'PAYMENT_PENDING', steps: ['LOCK_SEATS', 'INITIATE_PAYMENT'], compState: 'NONE', compReason: null, at: minsAgo(4) },
    { saga: 'ca008923-0000-0000-0000-000000008923', booking: 'b0008923-0000-0000-0000-000000008923', user: 'a1b2c3d4-0000-0000-0000-000000000127', flight: 'd0000000-0000-0000-0000-000000000021', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(3) },
    { saga: 'ca008924-0000-0000-0000-000000008924', booking: 'b0008924-0000-0000-0000-000000008924', user: 'a1b2c3d4-0000-0000-0000-000000000128', flight: 'd0000000-0000-0000-0000-000000000022', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(3) },
    { saga: 'ca008925-0000-0000-0000-000000008925', booking: 'b0008925-0000-0000-0000-000000008925', user: 'a1b2c3d4-0000-0000-0000-000000000130', flight: 'd0000000-0000-0000-0000-000000000023', state: 'COMPENSATED',     steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'RELEASE_SEAT_LOCKS'], compState: 'COMPLETED', compReason: 'Giao dịch thanh toán MoMo không đủ số dư', at: daysAgo(2) },
    { saga: 'ca008926-0000-0000-0000-000000008926', booking: 'b0008926-0000-0000-0000-000000008926', user: 'a1b2c3d4-0000-0000-0000-000000000121', flight: 'd0000000-0000-0000-0000-000000000024', state: 'COMPENSATED',     steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'REFUND_PAYMENT', 'RELEASE_SEAT_LOCKS'], compState: 'COMPLETED', compReason: 'Khách hàng đổi kế hoạch công tác, hoàn vé Thương gia', at: daysAgo(2) },
    { saga: 'ca008927-0000-0000-0000-000000008927', booking: 'b0008927-0000-0000-0000-000000008927', user: 'a1b2c3d4-0000-0000-0000-000000000122', flight: 'd0000000-0000-0000-0000-000000000026', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(1) },
    { saga: 'ca008928-0000-0000-0000-000000008928', booking: 'b0008928-0000-0000-0000-000000008928', user: 'a1b2c3d4-0000-0000-0000-000000000127', flight: 'd0000000-0000-0000-0000-000000000027', state: 'COMPLETED',       steps: ['LOCK_SEATS', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: daysAgo(1) },
    { saga: 'ca008929-0000-0000-0000-000000008929', booking: 'b0008929-0000-0000-0000-000000008929', user: 'a1b2c3d4-0000-0000-0000-000000000128', flight: 'd0000000-0000-0000-0000-000000000028', state: 'PAYMENT_PENDING', steps: ['LOCK_SEATS', 'INITIATE_PAYMENT'], compState: 'NONE', compReason: null, at: minsAgo(3) },
    { saga: 'ca008930-0000-0000-0000-000000008930', booking: 'b0008930-0000-0000-0000-000000008930', user: 'a1b2c3d4-0000-0000-0000-000000000128', flight: keD2S36FlightId,                         state: 'COMPLETED',       steps: ['LOCK_SEATS', 'APPLY_VOUCHER', 'INITIATE_PAYMENT', 'CONFIRM_BOOKING', 'ISSUE_TICKETS', 'ACCRUE_LOYALTY'], compState: 'NONE', compReason: null, at: hoursAgo(12) }
];

sagaSeeds.forEach((s) => {
    bDb.saga_instance_states.replaceOne(
        { _id: UUID(s.saga) },
        {
            _id: UUID(s.saga),
            saga_id: s.saga,
            booking_id: s.booking,
            bookingId: UUID(s.booking),
            userId: UUID(s.user),
            flightId: UUID(s.flight),
            status: s.state,
            state: s.state,
            seatLockOwner: s.state === 'PAYMENT_PENDING' ? UUID(s.booking) : null,
            current_step: s.steps[s.steps.length - 1],
            completedSteps: s.steps,
            compensationState: s.compState,
            compensationReason: s.compReason,
            attempts: 1,
            version: NumberLong(1),
            createdAt: s.at,
            updatedAt: now
        },
        { upsert: true }
    );
});

// 2. Notification Logs (Identity & Notification Service - identity_mongo)
const iDb = db.getSiblingDB(identityDbName);
const notifSeeds = [
    { event_id: 'a1b2c3d4-0000-4000-8000-000000000901', user_id: 'a1b2c3d4-0000-0000-0000-000000000003', channel: 'EMAIL', template: 'BOOKING_CONFIRMATION', provider_response: { message_id: 'seed-message-001' }, status: 'SENT', timestamp: hoursAgo(1) },
    { event_id: 'a1b2c3d4-0000-4000-8000-000000000902', user_id: 'a1b2c3d4-0000-0000-0000-000000000101', channel: 'EMAIL', template: 'BOOKING_CONFIRMATION', provider_response: { message_id: 'seed-message-002' }, status: 'SENT', timestamp: daysAgo(7) },
    { event_id: 'a1b2c3d4-0000-4000-8000-000000000903', user_id: 'a1b2c3d4-0000-0000-0000-000000000102', channel: 'SMS',   template: 'TICKET_ISSUED',        provider_response: { message_id: 'seed-sms-003' },     status: 'SENT', timestamp: daysAgo(7) },
    { event_id: 'a1b2c3d4-0000-4000-8000-000000000904', user_id: 'a1b2c3d4-0000-0000-0000-000000000105', channel: 'EMAIL', template: 'REFUND_COMPLETED',     provider_response: { message_id: 'seed-message-004' }, status: 'SENT', timestamp: daysAgo(6) },
    { event_id: 'a1b2c3d4-0000-4000-8000-000000000905', user_id: 'a1b2c3d4-0000-0000-0000-000000000118', channel: 'EMAIL', template: 'BOOKING_CONFIRMATION', provider_response: { message_id: 'seed-message-005' }, status: 'SENT', timestamp: daysAgo(1) },
    { event_id: 'a1b2c3d4-0000-4000-8000-000000000906', user_id: 'a1b2c3d4-0000-0000-0000-000000000128', channel: 'EMAIL', template: 'LOYALTY_TIER_UPGRADE', provider_response: { message_id: 'seed-message-006' }, status: 'SENT', timestamp: hoursAgo(11) }
];

notifSeeds.forEach((n) => {
    iDb.notification_logs.replaceOne(
        { event_id: n.event_id, channel: n.channel },
        n,
        { upsert: true }
    );
});

// 3. Loyalty Transaction History (Loyalty Service - loyalty_mongo)
const lDb = db.getSiblingDB(loyaltyDbName);
const loyaltyBookingIds = [
    'b1b2c3d4-0000-0000-0000-000000000001',
    'b0008901-0000-0000-0000-000000008901',
    'b0008902-0000-0000-0000-000000008902',
    'b0008904-0000-0000-0000-000000008904',
    'b0008906-0000-0000-0000-000000008906',
    'b0008912-0000-0000-0000-000000008912',
    'b0008915-0000-0000-0000-000000008915',
    'b0008924-0000-0000-0000-000000008924',
    'b0008930-0000-0000-0000-000000008930'
];
lDb.loyalty_transaction_history.deleteMany({ booking_id: { $in: loyaltyBookingIds } });
lDb.loyalty_transaction_history.insertMany([
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000003', type: 'EARN', points: 150,   booking_id: 'b1b2c3d4-0000-0000-0000-000000000001', reason: 'Tích điểm xuất vé VN123', timestamp: hoursAgo(1) },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000101', type: 'EARN', points: 3100,  booking_id: 'b0008901-0000-0000-0000-000000008901', reason: 'Tích điểm xuất vé VN214 (AERO8901)', timestamp: daysAgo(7) },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000102', type: 'EARN', points: 3700,  booking_id: 'b0008902-0000-0000-0000-000000008902', reason: 'Tích điểm xuất vé Thương gia VN214 (AERO8902)', timestamp: daysAgo(7) },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000104', type: 'EARN', points: 4050,  booking_id: 'b0008904-0000-0000-0000-000000008904', reason: 'Tích điểm xuất vé Thương gia QH208 (AERO8904)', timestamp: daysAgo(6) },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000106', type: 'EARN', points: 4770,  booking_id: 'b0008906-0000-0000-0000-000000008906', reason: 'Tích điểm xuất vé VN202 (AERO8906)', timestamp: daysAgo(7) },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000112', type: 'EARN', points: 2780,  booking_id: 'b0008912-0000-0000-0000-000000008912', reason: 'Tích điểm xuất vé QH152 (AERO8912)', timestamp: daysAgo(3) },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000118', type: 'EARN', points: 4900,  booking_id: 'b0008915-0000-0000-0000-000000008915', reason: 'Tích điểm xuất vé Thương gia SQ178 (AERO8915)', timestamp: daysAgo(1) },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000128', type: 'EARN', points: 3530,  booking_id: 'b0008924-0000-0000-0000-000000008924', reason: 'Tích điểm xuất vé 0V8055 (AERO8924)', timestamp: daysAgo(3) },
    { user_id: 'a1b2c3d4-0000-0000-0000-000000000128', type: 'EARN', points: 14200, booking_id: 'b0008930-0000-0000-0000-000000008930', reason: 'Tích điểm xuất vé Thương gia quốc tế KE (AERO8930)', timestamp: hoursAgo(12) }
]);

print('>>> [AERO_SOA] seed_06_mongo.js: Seeded Saga states, Notifications, and Loyalty history (+/- 7 days) successfully! <<<');
