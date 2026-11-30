import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import amqp from 'amqplib';
import mongoose from 'mongoose';

const RABBIT_URL = 'amqp://aero_admin:rabbit_dev_secret_123@localhost:5672/';
const MONGO_URL = 'mongodb://identity_service_user:identity_mongo_secret_123@localhost:27017/identity_mongo?authSource=admin';
const MAILPIT_API = 'http://127.0.0.1:8025/api/v1';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('E2E Integration: TicketIssued Saga Event -> RabbitMQ -> Consumer -> Mailpit & MongoDB logs', async (t) => {
  console.log('\n--- 1. Kết nối RabbitMQ & MongoDB ---');
  const rabbitConn = await amqp.connect(RABBIT_URL);
  const rabbitChan = await rabbitConn.createConfirmChannel();

  const mongoConn = await mongoose.createConnection(MONGO_URL).asPromise();
  const NotificationLog = mongoConn.collection('notification_logs');

  const bookingId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const eventId = crypto.randomUUID();
  const sagaId = crypto.randomUUID();
  const correlationId = crypto.randomUUID();
  // Real active user in identity_db: Gia Bảo Nguyễn <ngbao.bmt@gmail.com>
  const userId = 'f0a18703-d08e-4976-8d2f-ebf1f8413cd9';

  const ticketEvent = {
    eventId,
    eventType: 'TicketIssued',
    eventVersion: 1,
    occurredAt: new Date().toISOString(),
    producer: 'booking-seat-service',
    sagaId,
    correlationId,
    payload: {
      bookingId,
      userId,
      paymentId,
      tickets: [
        {
          ticketId: crypto.randomUUID(),
          seatId: crypto.randomUUID(),
          pnrCode: 'VN7799',
          qrCode: `AERO:QR:${bookingId}:VN7799`,
          cabinClass: 'BUSINESS'
        }
      ]
    }
  };

  console.log(`--- 2. Publish TicketIssued [eventId: ${eventId}] lên aero.saga.events (ticket.issued) ---`);
  const published = rabbitChan.publish(
    'aero.saga.events',
    'ticket.issued',
    Buffer.from(JSON.stringify(ticketEvent)),
    { persistent: true, contentType: 'application/json' }
  );
  assert.ok(published, 'Message publish confirmed to aero.saga.events');
  await rabbitChan.waitForConfirms();

  console.log('--- 3. Đợi identity-notification-service tiêu thụ message (3 giây)... ---');
  await sleep(3000);

  console.log('--- 4. Kiểm tra MongoDB notification_logs ---');
  const logs = await NotificationLog.find({ event_id: eventId }).toArray();
  console.log(`   Tìm thấy ${logs.length} bản ghi log trong MongoDB cho eventId: ${eventId}`);
  assert.ok(logs.length >= 1, 'MongoDB should contain notification logs for the event');

  const emailLog = logs.find((l) => l.channel === 'EMAIL');
  assert.ok(emailLog, 'EMAIL log should exist');
  assert.equal(emailLog.status, 'SENT', 'EMAIL log status should be SENT');
  assert.equal(emailLog.template, 'E_TICKET');
  console.log(`   ✔ EMAIL Log: Status = ${emailLog.status}, Template = ${emailLog.template}`);

  const pushLog = logs.find((l) => l.channel === 'PUSH');
  assert.ok(pushLog, 'PUSH log should exist');
  assert.equal(pushLog.status, 'SENT', 'PUSH log status should be SENT');
  console.log(`   ✔ PUSH Log: Status = ${pushLog.status}`);

  console.log('--- 5. Kiểm tra Mailpit HTTP API xem email E-Ticket đã tới chưa ---');
  const mailRes = await fetch(`${MAILPIT_API}/messages`);
  assert.equal(mailRes.status, 200, 'Mailpit API should return 200');
  const mailData = await mailRes.json();
  const matchedMail = mailData.messages?.find((m) =>
    m.Subject.includes(bookingId) || m.To.some((to) => to.Address === 'passenger1@aero.test')
  );
  assert.ok(matchedMail, 'Mailpit should have captured the E-Ticket email');
  console.log(`   ✔ Mailpit: Nhận email thành công! Subject: "${matchedMail.Subject}"`);
  console.log(`   ✔ Mailpit ID: ${matchedMail.ID}, Attachments count: ${matchedMail.Attachments}`);

  // Fetch detail to verify PDF attachment
  const detailRes = await fetch(`${MAILPIT_API}/message/${matchedMail.ID}`);
  const mailDetail = await detailRes.json();
  assert.ok(mailDetail.Attachments && mailDetail.Attachments.length > 0, 'Email should have attachments');
  const pdfAttach = mailDetail.Attachments.find((a) => (a.FileName || a.Filename || '').endsWith('.pdf'));
  assert.ok(pdfAttach, 'Email attachment should be the E-ticket PDF');
  console.log(`   ✔ File đính kèm PDF: ${pdfAttach.FileName || pdfAttach.Filename} (${pdfAttach.Size} bytes)`);

  console.log('--- 6. Kiểm tra Tính Chống Xử Lý Trùng Lặp (Idempotency) ---');
  const initialMailCount = mailData.total;
  // Publish lại cùng eventId lần 2
  rabbitChan.publish(
    'aero.saga.events',
    'ticket.issued',
    Buffer.from(JSON.stringify(ticketEvent)),
    { persistent: true, contentType: 'application/json' }
  );
  await rabbitChan.waitForConfirms();
  await sleep(2000);

  const mailRes2 = await fetch(`${MAILPIT_API}/messages`);
  const mailData2 = await mailRes2.json();
  assert.equal(
    mailData2.total,
    initialMailCount,
    'Mailpit message count must NOT increase when duplicate message is re-delivered (Idempotency)'
  );

  const logsAfterDuplicate = await NotificationLog.find({ event_id: eventId }).toArray();
  assert.equal(logsAfterDuplicate.length, logs.length, 'No new records should be inserted in MongoDB on duplicate');
  console.log('   ✔ Idempotency: Không gửi lại email, không tạo bản ghi trùng lặp trong DB!');

  await rabbitChan.close();
  await rabbitConn.close();
  await mongoConn.close();
  console.log('--- Test E2E Hoàn tất thành công rực rỡ! ---\n');
});

test('E2E Integration: Unrecoverable / Missing User -> NACK without requeue -> DLQ & FAILED status in MongoDB', async () => {
  const rabbitConn = await amqp.connect(RABBIT_URL);
  const rabbitChan = await rabbitConn.createConfirmChannel();

  const mongoConn = await mongoose.createConnection(MONGO_URL).asPromise();
  const NotificationLog = mongoConn.collection('notification_logs');

  const deadLetterQueue = 'dead.letter.queue';
  await rabbitChan.assertQueue(deadLetterQueue, { durable: true });

  const eventId = crypto.randomUUID();
  const missingUserId = crypto.randomUUID(); // Valid UUID format, but not in Postgres!

  const invalidTicketEvent = {
    eventId,
    eventType: 'TicketIssued',
    eventVersion: 1,
    occurredAt: new Date().toISOString(),
    producer: 'booking-seat-service',
    sagaId: crypto.randomUUID(),
    correlationId: crypto.randomUUID(),
    payload: {
      bookingId: crypto.randomUUID(),
      userId: missingUserId,
      paymentId: crypto.randomUUID(),
      tickets: [
        {
          ticketId: crypto.randomUUID(),
          seatId: crypto.randomUUID(),
          pnrCode: 'VN9999',
          qrCode: 'AERO:QR:FAIL',
          cabinClass: 'ECONOMY'
        }
      ]
    }
  };

  console.log(`--- 1. Publish TicketIssued with Missing User [eventId: ${eventId}] ---`);
  rabbitChan.publish(
    'aero.saga.events',
    'ticket.issued',
    Buffer.from(JSON.stringify(invalidTicketEvent)),
    { persistent: true, contentType: 'application/json' }
  );
  await rabbitChan.waitForConfirms();
  await sleep(3000);

  console.log('--- 2. Kiểm tra MongoDB notification_logs xem có ghi nhận FAILED không ---');
  const logs = await NotificationLog.find({ event_id: eventId }).toArray();
  assert.ok(logs.length >= 1, 'MongoDB should have created FAILED log entries');
  const emailLog = logs.find((l) => l.channel === 'EMAIL');
  assert.ok(emailLog, 'EMAIL log should exist');
  assert.equal(emailLog.status, 'FAILED', 'EMAIL log status must be FAILED');
  console.log(`   ✔ EMAIL Log: Status = ${emailLog.status}, Error = ${emailLog.provider_response?.message || emailLog.provider_response?.error}`);

  const pushLog = logs.find((l) => l.channel === 'PUSH');
  assert.ok(pushLog, 'PUSH log should exist');
  assert.equal(pushLog.status, 'FAILED', 'PUSH log status must be FAILED');
  console.log(`   ✔ PUSH Log: Status = ${pushLog.status}`);

  console.log('--- 3. Kiểm tra message được đẩy sang dead.letter.queue (DLQ) ---');
  // Check DLQ queue info
  const qInfo = await rabbitChan.checkQueue(deadLetterQueue);
  assert.ok(qInfo.messageCount >= 1, 'DLQ must contain dead-lettered message');
  console.log(`   ✔ dead.letter.queue có ${qInfo.messageCount} messages!`);

  await rabbitChan.close();
  await rabbitConn.close();
  await mongoConn.close();
  console.log('--- Test Error / DLQ Hoàn tất thành công! ---\n');
});

