import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { readFile } from 'node:fs/promises';
import { EmailService } from '../src/services/notification/email.service.js';
import { TicketIssuedHandler } from '../src/events/ticketIssued.consumer.js';
import { startNotificationConsumer, NonRetryableNotificationError } from '../src/events/userRegistered.consumer.js';
import { validateTicketIssuedEvent } from '../src/contracts/ticketIssued.contract.js';
import env from '../src/config/env.js';
import { FakeNotificationLogRepository, FakeUserRepository } from './helpers/fake.repositories.js';

const uuid = () => crypto.randomUUID();
const makeEvent = (userId = uuid()) => ({
  eventId: uuid(),
  eventType: 'TicketIssued',
  eventVersion: 1,
  occurredAt: new Date().toISOString(),
  producer: 'booking-seat-service',
  sagaId: uuid(),
  correlationId: uuid(),
  causationId: uuid(),
  payload: {
    bookingId: uuid(),
    userId,
    paymentId: uuid(),
    tickets: [
      { ticketId: uuid(), seatId: uuid(), pnrCode: 'AERO123', qrCode: 'signed-qr-value-1', cabinClass: 'ECONOMY' },
      { ticketId: uuid(), seatId: uuid(), pnrCode: 'AERO456', qrCode: 'signed-qr-value-2', cabinClass: 'BUSINESS' }
    ]
  }
});

test('TicketIssued runtime validator follows the shared v1 payload without invented journey fields', async () => {
  const event = makeEvent();
  assert.deepEqual(validateTicketIssuedEvent(event), event);
  assert.throws(
    () => validateTicketIssuedEvent({
      ...event,
      payload: { ...event.payload, flightNumber: 'AR123' }
    }),
    /unrecognized|Invalid/i
  );
  assert.throws(
    () => validateTicketIssuedEvent({
      ...event,
      payload: {
        ...event.payload,
        tickets: [{ ...event.payload.tickets[0], seatNumber: '12A' }]
      }
    }),
    /unrecognized|Invalid/i
  );

  const shared = JSON.parse(await readFile(
    new URL('../../../../shared/contracts/events/saga-messages.json', import.meta.url),
    'utf8'
  ));
  const ticketPayload = shared.$defs.TicketIssued.allOf[1].properties.payload;
  assert.deepEqual(ticketPayload.required, ['bookingId', 'userId', 'paymentId', 'tickets']);
  assert.equal(ticketPayload.properties.tickets.items.properties.seatNumber, undefined);
});

test('e-ticket email contains contract data, QR images and exactly one PDF attachment', async () => {
  const event = makeEvent();
  let message;
  const email = new EmailService(async (options) => {
    message = options;
    return { messageId: 'mailpit-ticket-id', response: '250 accepted' };
  });
  const response = await email.sendETicket({ to: 'ticket@example.com', event });

  assert.match(message.html, new RegExp(event.payload.bookingId));
  assert.match(message.html, new RegExp(event.payload.paymentId));
  assert.match(message.html, /data:image\/png;base64,/);
  assert.equal(message.html.includes('flight'), false);
  assert.equal(message.html.includes('seatNumber'), false);
  assert.equal(message.attachments.length, 1);
  assert.equal(message.attachments[0].contentType, 'application/pdf');
  assert.equal(message.attachments[0].content.subarray(0, 4).toString(), '%PDF');
  assert.deepEqual(response, { messageId: 'mailpit-ticket-id', response: '250 accepted' });
});

test('TicketIssued sends one EMAIL and replay keeps one durable SENT log', async () => {
  const users = new FakeUserRepository();
  const notifications = new FakeNotificationLogRepository();
  const user = await users.create({
    email: 'ticket@example.com', full_name: 'Ticket User', status: 'ACTIVE'
  });
  const event = makeEvent(user.id);
  let sends = 0;
  const handler = new TicketIssuedHandler({
    users,
    notifications,
    email: {
      async sendETicket({ to, event: delivered }) {
        sends += 1;
        assert.equal(to, user.email);
        assert.equal(delivered.eventId, event.eventId);
        return { messageId: 'provider-id' };
      }
    }
  });

  const delivered = await handler.handle(event);
  const replay = await handler.handle(event);
  assert.equal(delivered.log.status, 'SENT');
  assert.equal(replay.duplicate, true);
  assert.equal(sends, 1);
  assert.equal(notifications.logs.size, 1);
  const log = await notifications.findByEventAndChannel(event.eventId, 'EMAIL');
  assert.equal(log.template, 'E_TICKET');
  assert.equal(log.user_id, user.id);
});

test('TicketIssued retries only the unfinished EMAIL channel and marks final failure', async () => {
  const users = new FakeUserRepository();
  const notifications = new FakeNotificationLogRepository();
  const user = await users.create({ email: 'retry@example.com', full_name: 'Retry', status: 'ACTIVE' });
  const event = makeEvent(user.id);
  let attempts = 0;
  const handler = new TicketIssuedHandler({
    users,
    notifications,
    email: {
      async sendETicket() {
        attempts += 1;
        throw new Error('SMTP unavailable');
      }
    }
  });
  await assert.rejects(handler.handle(event), /SMTP unavailable/);
  await assert.rejects(handler.handle(event, { isRetry: true }), /SMTP unavailable/);
  assert.equal(attempts, 2);
  assert.equal(notifications.logs.size, 1);
  assert.equal((await notifications.findByEventAndChannel(event.eventId, 'EMAIL')).status, 'RETRYING');
  await handler.markFailed(event, new Error('SMTP unavailable'));
  assert.equal((await notifications.findByEventAndChannel(event.eventId, 'EMAIL')).status, 'FAILED');
  assert.equal(await notifications.findByEventAndChannel(event.eventId, 'PUSH'), null);
});

test('TicketIssued rejects invalid events and non-active recipients before SMTP', async () => {
  const users = new FakeUserRepository();
  const notifications = new FakeNotificationLogRepository();
  const pending = await users.create({
    email: 'pending-ticket@example.com', full_name: 'Pending', status: 'PENDING_VERIFICATION'
  });
  let sends = 0;
  const handler = new TicketIssuedHandler({
    users,
    notifications,
    email: { async sendETicket() { sends += 1; } }
  });
  await assert.rejects(handler.handle({ eventType: 'TicketIssued' }), NonRetryableNotificationError);
  await assert.rejects(handler.handle(makeEvent(pending.id)), NonRetryableNotificationError);
  assert.equal(sends, 0);
});

test('notification worker dispatches TicketIssued by routing key', async () => {
  let consume;
  let handled = 0;
  const acks = [];
  const channel = {
    async prefetch() {},
    async consume(_queue, callback) { consume = callback; return { consumerTag: 'phase5-worker' }; },
    ack(message) { acks.push(message); },
    nack() { assert.fail('Valid TicketIssued must not be rejected'); },
    async cancel() {}
  };
  const ticketHandler = {
    async handle(event) { handled += 1; assert.equal(event.eventType, 'TicketIssued'); },
    async markFailed() {}
  };
  await startNotificationConsumer({
    channel,
    handler: { async handle() { assert.fail('Wrong handler'); } },
    ticketHandler,
    pushHandler: { async handle() {}, async markFailed() {} },
    retryPublisher: async () => {}
  });
  const event = makeEvent();
  await consume({
    content: Buffer.from(JSON.stringify(event)),
    fields: { routingKey: 'ticket.issued' },
    properties: { headers: {} }
  });
  assert.equal(handled, 1);
  assert.equal(acks.length, 1);
});

test('TicketIssued SMTP failure follows 5s/30s/120s retry then FAILED/DLQ without compensation', async () => {
  let consume;
  const published = [];
  let acked = 0;
  let markedFailed = 0;
  const nacks = [];
  const channel = {
    async prefetch() {},
    async consume(_queue, callback) { consume = callback; return { consumerTag: 'phase5-retry' }; },
    ack() { acked += 1; },
    nack(_message, allUpTo, requeue) { nacks.push([allUpTo, requeue]); },
    async cancel() {}
  };
  await startNotificationConsumer({
    channel,
    handler: { async handle() { assert.fail('Wrong handler'); } },
    ticketHandler: {
      async handle() { throw new Error('SMTP down'); },
      async markFailed() { markedFailed += 1; }
    },
    pushHandler: { async handle() {}, async markFailed() {} },
    retryPublisher: async (...args) => { published.push(args); }
  });
  const event = makeEvent();
  const message = (retryCount) => ({
    content: Buffer.from(JSON.stringify(event)),
    fields: {
      routingKey: retryCount === 0 ? 'ticket.issued' : env.RABBITMQ.ROUTING_KEYS.RETRY_RETURN
    },
    properties: { headers: { 'x-notification-retry-count': retryCount } }
  });
  for (let retryCount = 0; retryCount < env.NOTIFICATION_WORKER.MAX_RETRIES; retryCount += 1) {
    await consume(message(retryCount));
  }
  assert.equal(acked, 3);
  assert.deepEqual(
    published.map((args) => args[1]),
    [
      env.RABBITMQ.ROUTING_KEYS.RETRY_5S,
      env.RABBITMQ.ROUTING_KEYS.RETRY_30S,
      env.RABBITMQ.ROUTING_KEYS.RETRY_120S
    ]
  );
  assert.ok(published.every((args) => args[0] === env.RABBITMQ.EXCHANGES.NOTIFICATION_RETRY));
  await consume(message(env.NOTIFICATION_WORKER.MAX_RETRIES));
  assert.equal(markedFailed, 1);
  assert.deepEqual(nacks, [[false, false]]);
  assert.equal(JSON.stringify(published).includes('compens'), false);
});
