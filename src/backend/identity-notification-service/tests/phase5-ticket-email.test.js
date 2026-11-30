import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { readFile } from 'node:fs/promises';
import { EmailService } from '../src/services/notification/email.service.js';
import { TicketIssuedHandler } from '../src/events/ticketIssued.consumer.js';
import { PaymentFailedHandler, FlightEventHandler } from '../src/events/businessEvents.consumer.js';
import { BookingInternalClient, BookingInternalClientError } from '../src/clients/booking.client.js';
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

test('TicketIssued accepts canonical UUID values persisted by legacy demo fixtures', () => {
  const event = makeEvent('a1b2c3d4-0000-0000-0000-000000000003');
  event.payload.tickets[0].seatId = 'e1b2c3d4-0000-0000-0000-00000000012a';

  assert.deepEqual(validateTicketIssuedEvent(event), event);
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

test('PaymentFailedHandler resolves user from Redis payment session, sends email idempotently, and handles broadcast safely', async () => {
  const users = new FakeUserRepository();
  const notifications = new FakeNotificationLogRepository();
  const user = await users.create({
    email: 'payfail@example.com', full_name: 'PayFail User', status: 'ACTIVE'
  });
  const paymentId = uuid();
  const sentEmails = [];
  const wsEmits = [];
  const handler = new PaymentFailedHandler({
    users,
    notifications,
    email: {
      async sendPaymentFailedNotice(msg) {
        sentEmails.push(msg);
        return { messageId: 'fail-mail-1' };
      }
    },
    redis: {
      async get(key) {
        if (key === `payment:otp:${paymentId}`) return JSON.stringify({ userId: user.id });
        return null;
      }
    },
    bookingClient: { async getBookingOwner() { return null; } },
    websocket: {
      io: {},
      emitToUser(targetUserId, payload) {
        wsEmits.push({ targetUserId, payload });
      }
    }
  });

  const evt = {
    eventId: uuid(),
    eventType: 'PaymentFailed',
    eventVersion: 1,
    occurredAt: new Date().toISOString(),
    producer: 'payment-service',
    sagaId: uuid(),
    correlationId: uuid(),
    causationId: uuid(),
    payload: { paymentId, bookingId: uuid(), code: 'PAYMENT_DECLINED', reason: 'Insufficient funds' }
  };

  const first = await handler.handle(evt);
  const replay = await handler.handle(evt);
  assert.equal(first.delivered, true);
  assert.equal(first.log.status, 'SENT');
  assert.equal(replay.duplicate, true);
  assert.equal(sentEmails.length, 1);
  assert.equal(wsEmits.length, 1);
  assert.equal(wsEmits[0].targetUserId, user.id);

  // Domain event without userId resolves authoritatively via Booking internal client
  const bookedUser = await users.create({
    email: 'owner.lookup@example.com', full_name: 'Owner Lookup', status: 'ACTIVE'
  });
  const bookingLookupHandler = new PaymentFailedHandler({
    users,
    notifications,
    email: {
      async sendPaymentFailedNotice(msg) {
        sentEmails.push(msg);
        return { messageId: 'fail-mail-2' };
      }
    },
    redis: { async get() { return null; } },
    bookingClient: {
      async getBookingOwner(bId) {
        return bId === evt.payload.bookingId ? bookedUser.id : null;
      }
    },
    websocket: { io: {}, emitToUser() {} }
  });
  const resolvedViaBooking = await bookingLookupHandler.handle({
    ...evt,
    eventId: uuid(),
    payload: { ...evt.payload, paymentId: uuid() }
  });
  assert.equal(resolvedViaBooking.delivered, true);
  assert.equal(sentEmails[sentEmails.length - 1].to, 'owner.lookup@example.com');

  // Missing authoritative recipient is terminal and must enter the DLQ instead of being ACKed silently.
  await assert.rejects(
    handler.handle({
      ...evt,
      eventId: uuid(),
      payload: { ...evt.payload, paymentId: uuid() }
    }),
    NonRetryableNotificationError
  );
});

test('BookingInternalClient distinguishes not-found from retryable dependency failures', async () => {
  const notFoundClient = new BookingInternalClient({
    baseUrl: 'http://booking-seat-service:8082',
    internalSecret: 'test-secret',
    fetchImpl: async () => ({ ok: false, status: 404 })
  });
  assert.equal(await notFoundClient.getBookingOwner(uuid()), null);

  const unavailableClient = new BookingInternalClient({
    baseUrl: 'http://booking-seat-service:8082',
    internalSecret: 'test-secret',
    fetchImpl: async () => ({ ok: false, status: 503 })
  });
  await assert.rejects(
    unavailableClient.getAffectedPassengers(uuid()),
    (error) => error instanceof BookingInternalClientError && error.status === 503
  );

  const networkClient = new BookingInternalClient({
    baseUrl: 'http://booking-seat-service:8082',
    internalSecret: 'test-secret',
    fetchImpl: async () => { throw new Error('connection refused'); }
  });
  await assert.rejects(networkClient.getBookingOwner(uuid()), BookingInternalClientError);
});

test('FlightEventHandler and notification consumer dispatch payment.failed and flight.* events', async () => {
  const users = new FakeUserRepository();
  const notifications = new FakeNotificationLogRepository();
  const user = await users.create({
    email: 'flight@example.com', full_name: 'Flight Passenger', status: 'ACTIVE'
  });
  const sentFlightNotices = [];
  const broadcasts = [];
  const flightHandler = new FlightEventHandler({
    users,
    notifications,
    email: {
      async sendFlightStatusNotice(msg) {
        sentFlightNotices.push(msg);
        return { messageId: 'flight-mail-1' };
      }
    },
    bookingClient: { async getAffectedPassengers() { return []; } },
    websocket: {
      io: { emit(name, payload) { broadcasts.push({ name, payload }); } },
      emitToUser() {}
    }
  });

  const broadcastEvt = {
    eventId: uuid(),
    eventType: 'FlightStatusChanged',
    eventVersion: 1,
    occurredAt: new Date().toISOString(),
    producer: 'flight-catalog-service',
    sagaId: '00000000-0000-0000-0000-000000000000',
    correlationId: uuid(),
    causationId: uuid(),
    payload: {
      flightId: uuid(),
      oldStatus: 'SCHEDULED',
      newStatus: 'DELAYED',
      reason: 'Weather delay'
    }
  };
  const broadcastRes = await flightHandler.handle(broadcastEvt);
  assert.equal(broadcastRes.broadcast, true);
  assert.equal(broadcasts.length, 1);

  const targetedEvt = {
    ...broadcastEvt,
    eventId: uuid(),
    payload: { ...broadcastEvt.payload, userId: user.id }
  };
  const targetedRes = await flightHandler.handle(targetedEvt);
  assert.equal(targetedRes.delivered, true);
  assert.equal(sentFlightNotices.length, 1);

  // Real Flight Catalog payload (no userId/affectedUserIds) resolves affected passengers via Booking internal contract
  const lookedUpNotices = [];
  const lookupFlightHandler = new FlightEventHandler({
    users,
    notifications,
    email: {
      async sendFlightStatusNotice(msg) {
        lookedUpNotices.push(msg);
        return { messageId: 'flight-lookup-1' };
      }
    },
    bookingClient: {
      async getAffectedPassengers(flightId) {
        return flightId === broadcastEvt.payload.flightId ? [user.id] : [];
      }
    },
    websocket: { io: {}, emitToUser() {} }
  });
  const lookedUpRes = await lookupFlightHandler.handle({
    ...broadcastEvt,
    eventId: uuid()
  });
  assert.equal(lookedUpRes.delivered, true);
  assert.equal(lookedUpNotices.length, 1);
  assert.equal(lookedUpNotices[0].to, user.email);

  let consume;
  const acks = [];
  const dispatched = [];
  await startNotificationConsumer({
    channel: {
      async prefetch() {},
      async consume(_q, cb) { consume = cb; return { consumerTag: 'biz-worker' }; },
      ack(m) { acks.push(m); },
      nack() { assert.fail('Valid business events must not nack'); },
      async cancel() {}
    },
    paymentFailedHandler: { async handle(e) { dispatched.push(e.eventType); }, async markFailed() {} },
    flightEventHandler: { async handle(e) { dispatched.push(e.eventType); }, async markFailed() {} },
    retryPublisher: async () => {}
  });

  await consume({
    content: Buffer.from(JSON.stringify({ eventId: uuid(), eventType: 'PaymentFailed', payload: {} })),
    fields: { routingKey: 'payment.failed' },
    properties: { headers: {} }
  });
  await consume({
    content: Buffer.from(JSON.stringify(broadcastEvt)),
    fields: { routingKey: 'flight.status.changed' },
    properties: { headers: {} }
  });
  await consume({
    content: Buffer.from(JSON.stringify({ ...broadcastEvt, eventType: 'FlightDeparted' })),
    fields: { routingKey: 'flight.departed' },
    properties: { headers: {} }
  });
  assert.deepEqual(dispatched, ['PaymentFailed', 'FlightStatusChanged', 'FlightDeparted']);
  assert.equal(acks.length, 3);
});
