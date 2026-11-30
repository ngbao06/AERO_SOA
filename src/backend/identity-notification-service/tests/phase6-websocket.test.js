import './helpers/test-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createServer } from 'node:http';
import { io as createClient } from 'socket.io-client';
import { signAccessToken } from '../src/config/jwt.js';
import {
  TicketPushHandler,
  WebSocketService
} from '../src/services/notification/websocket.service.js';
import { FakeNotificationLogRepository, FakeUserRepository } from './helpers/fake.repositories.js';

const listen = async (server) => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => resolve(server.address().port));
});

const connect = (url, token, origin = 'http://allowed.example') => new Promise((resolve, reject) => {
  const socket = createClient(url, {
    path: '/socket.io/',
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    extraHeaders: {
      Origin: origin,
      ...(token ? { Cookie: `aero_access_token=${encodeURIComponent(token)}` } : {})
    }
  });
  socket.once('connect', () => resolve(socket));
  socket.once('connect_error', reject);
});

const rejectConnection = (url, token, expectedCode, origin = 'http://allowed.example') =>
  new Promise((resolve, reject) => {
    const socket = createClient(url, {
      path: '/socket.io/',
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      extraHeaders: {
        Origin: origin,
        ...(token ? { Cookie: `aero_access_token=${encodeURIComponent(token)}` } : {})
      }
    });
    socket.once('connect', () => {
      socket.close();
      reject(new Error('Connection unexpectedly succeeded'));
    });
    socket.once('connect_error', (error) => {
      socket.close();
      try {
        assert.equal(error.data?.code, expectedCode);
        resolve();
      } catch (assertionError) {
        reject(assertionError);
      }
    });
  });

const makeTicketEvent = (userId) => ({
  eventId: crypto.randomUUID(),
  eventType: 'TicketIssued',
  eventVersion: 1,
  occurredAt: new Date().toISOString(),
  producer: 'booking-seat-service',
  sagaId: crypto.randomUUID(),
  correlationId: crypto.randomUUID(),
  causationId: crypto.randomUUID(),
  payload: {
    bookingId: crypto.randomUUID(),
    userId,
    paymentId: crypto.randomUUID(),
    tickets: [{
      ticketId: crypto.randomUUID(),
      seatId: crypto.randomUUID(),
      pnrCode: 'WS123',
      qrCode: 'must-not-be-emitted',
      cabinClass: 'ECONOMY'
    }]
  }
});

test('Socket.IO authenticates signed JWT, checks revocation/status and isolates user rooms', async () => {
  const users = new FakeUserRepository();
  const first = await users.create({ email: 'one@example.com', full_name: 'One', status: 'ACTIVE' });
  const second = await users.create({ email: 'two@example.com', full_name: 'Two', status: 'ACTIVE' });
  const pending = await users.create({ email: 'pending@example.com', full_name: 'Pending' });
  const revoked = new Set();
  const tokens = { async isAccessTokenBlacklisted(jti) { return revoked.has(jti); } };
  const websocket = new WebSocketService({
    users,
    tokens,
    allowedOrigins: ['http://allowed.example']
  });
  const server = createServer();
  websocket.initialize(server);
  const port = await listen(server);
  const url = `http://127.0.0.1:${port}`;
  const firstJti = crypto.randomUUID();
  const secondJti = crypto.randomUUID();
  const firstToken = signAccessToken({ userId: first.id, email: first.email, role: first.role, jti: firstJti });
  const secondToken = signAccessToken({ userId: second.id, email: second.email, role: second.role, jti: secondJti });
  const firstSocket = await connect(url, firstToken);
  const secondSocket = await connect(url, secondToken);

  let secondReceived = false;
  secondSocket.on('notification', () => { secondReceived = true; });
  const received = new Promise((resolve) => firstSocket.once('notification', resolve));
  websocket.emitToUser(first.id, { eventId: 'only-first-user' });
  assert.deepEqual(await received, { eventId: 'only-first-user' });
  await new Promise((resolve) => setTimeout(resolve, 75));
  assert.equal(secondReceived, false);

  const forged = `${firstToken.slice(0, -1)}${firstToken.endsWith('a') ? 'b' : 'a'}`;
  await rejectConnection(url, forged, 'AUTHENTICATION_REQUIRED');
  // Query/handshake auth token without HttpOnly cookie must be rejected
  await new Promise((resolve, reject) => {
    const legacySocket = createClient(url, {
      path: '/socket.io/',
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: { token: firstToken },
      extraHeaders: { Origin: 'http://allowed.example' }
    });
    legacySocket.once('connect', () => {
      legacySocket.close();
      reject(new Error('Legacy auth.token unexpectedly succeeded without cookie'));
    });
    legacySocket.once('connect_error', (err) => {
      legacySocket.close();
      try {
        assert.equal(err.data?.code, 'AUTHENTICATION_REQUIRED');
        resolve();
      } catch (assertionError) {
        reject(assertionError);
      }
    });
  });
  revoked.add(firstJti);
  await rejectConnection(url, firstToken, 'TOKEN_REVOKED');
  const pendingToken = signAccessToken({
    userId: pending.id, email: pending.email, role: pending.role, jti: crypto.randomUUID()
  });
  await rejectConnection(url, pendingToken, 'FORBIDDEN');

  firstSocket.close();
  secondSocket.close();
  await websocket.close();
});

test('Socket.IO uses the Express origin allowlist', async () => {
  const users = new FakeUserRepository();
  const user = await users.create({ email: 'cors@example.com', full_name: 'Cors', status: 'ACTIVE' });
  const websocket = new WebSocketService({
    users,
    tokens: { async isAccessTokenBlacklisted() { return false; } },
    allowedOrigins: ['http://allowed.example']
  });
  const server = createServer();
  websocket.initialize(server);
  const port = await listen(server);
  const token = signAccessToken({
    userId: user.id, email: user.email, role: user.role, jti: crypto.randomUUID()
  });
  await assert.rejects(connect(`http://127.0.0.1:${port}`, token, 'http://blocked.example'));
  await websocket.close();
});

test('TicketIssued PUSH payload is redacted, durable and idempotent while user may be offline', async () => {
  const users = new FakeUserRepository();
  const notifications = new FakeNotificationLogRepository();
  const user = await users.create({ email: 'push@example.com', full_name: 'Push', status: 'ACTIVE' });
  const event = makeTicketEvent(user.id);
  const emissions = [];
  const handler = new TicketPushHandler({
    users,
    notifications,
    websocket: {
      emitToUser(userId, payload) {
        emissions.push({ userId, payload });
        return true;
      }
    }
  });
  const delivered = await handler.handle(event);
  const replay = await handler.handle(event);

  assert.equal(delivered.log.status, 'SENT');
  assert.equal(replay.duplicate, true);
  assert.equal(emissions.length, 1);
  assert.equal(emissions[0].userId, user.id);
  assert.equal(emissions[0].payload.eventId, event.eventId);
  assert.equal(emissions[0].payload.bookingId, event.payload.bookingId);
  assert.equal(emissions[0].payload.tickets[0].pnrCode, 'WS123');
  const serialized = JSON.stringify(emissions[0].payload);
  for (const forbidden of ['must-not-be-emitted', user.email, 'providerResponse', 'token']) {
    assert.equal(serialized.includes(forbidden), false);
  }
  assert.equal((await notifications.findByEventAndChannel(event.eventId, 'PUSH')).status, 'SENT');
  assert.equal(notifications.logs.size, 1);
});

test('PUSH failure is tracked separately and cannot overwrite successful EMAIL', async () => {
  const users = new FakeUserRepository();
  const notifications = new FakeNotificationLogRepository();
  const user = await users.create({ email: 'split@example.com', full_name: 'Split', status: 'ACTIVE' });
  const event = makeTicketEvent(user.id);
  await notifications.create({
    eventId: event.eventId, userId: user.id, channel: 'EMAIL', template: 'E_TICKET', status: 'SENT'
  });
  const handler = new TicketPushHandler({
    users,
    notifications,
    websocket: { emitToUser() { throw new Error('socket unavailable'); } }
  });
  await assert.rejects(handler.handle(event), /socket unavailable/);
  await handler.markFailed(event, new Error('socket unavailable'));
  assert.equal((await notifications.findByEventAndChannel(event.eventId, 'EMAIL')).status, 'SENT');
  assert.equal((await notifications.findByEventAndChannel(event.eventId, 'PUSH')).status, 'FAILED');
});
