import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import amqp from 'amqplib';
import { io } from 'socket.io-client';
import env from '../../src/config/env.js';
import { signAccessToken } from '../../src/config/jwt.js';

const gatewayUrl = process.env.GATEWAY_URL || 'http://127.0.0.1';
const mailpitUrl = process.env.MAILPIT_API_URL || 'http://127.0.0.1:8025';
const allowedOrigin = env.CORS_ORIGINS[0];
const password = 'Phase6!Pass123';

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const request = async (path, { token, ...options } = {}) => {
  const response = await fetch(`${gatewayUrl}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });
  const responseText = await response.text();
  const body = responseText ? JSON.parse(responseText) : null;
  return { response, body };
};

const waitForVerificationToken = async (email) => {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const listing = await fetch(`${mailpitUrl}/api/v1/messages`).then((response) => response.json());
    const message = listing.messages.find((candidate) =>
      candidate.Subject === 'Activate your AERO account'
      && candidate.To.some((recipient) => recipient.Address === email)
    );
    if (message) {
      const detail = await fetch(`${mailpitUrl}/api/v1/message/${message.ID}`).then((response) => response.json());
      const token = new URL(detail.Text.match(/https?:\/\/\S+/)[0]).searchParams.get('token');
      if (token) return token;
    }
    await delay(250);
  }
  throw new Error(`Activation email was not received for ${email}`);
};

const register = async (email, fullName) => {
  const { response, body } = await request('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, fullName, phone: '+84900000001' })
  });
  assert.equal(response.status, 201, JSON.stringify(body));
  return body.data.userId;
};

const activateAndLogin = async (email) => {
  const token = await waitForVerificationToken(email);
  const verification = await request('/api/v1/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token })
  });
  assert.equal(verification.response.status, 200, JSON.stringify(verification.body));

  const login = await request('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  assert.equal(login.response.status, 200, JSON.stringify(login.body));
  return login.body.data;
};

const connectSocket = (token) => new Promise((resolve, reject) => {
  const socket = io(gatewayUrl, {
    path: '/socket.io/',
    transports: ['websocket'],
    auth: { token },
    extraHeaders: { Origin: allowedOrigin },
    reconnection: false,
    timeout: 5000
  });
  socket.once('connect', () => resolve(socket));
  socket.once('connect_error', reject);
});

const expectConnectionRejected = async (token) => {
  const error = await new Promise((resolve, reject) => {
    const socket = io(gatewayUrl, {
      path: '/socket.io/',
      transports: ['websocket'],
      auth: { token },
      extraHeaders: { Origin: allowedOrigin },
      reconnection: false,
      timeout: 5000
    });
    socket.once('connect', () => {
      socket.close();
      reject(new Error('Socket connection unexpectedly succeeded'));
    });
    socket.once('connect_error', (connectionError) => {
      socket.close();
      resolve(connectionError);
    });
  });
  assert.ok(error.message);
};

const publishTicketIssued = async (event) => {
  const connection = await amqp.connect({
    protocol: 'amqp',
    hostname: process.env.RABBITMQ_E2E_HOST || '127.0.0.1',
    port: env.RABBITMQ.PORT,
    username: env.RABBITMQ.USER,
    password: env.RABBITMQ.PASS
  });
  const channel = await connection.createConfirmChannel();
  await channel.assertExchange(env.RABBITMQ.EXCHANGES.EVENTS, 'topic', { durable: true });
  channel.publish(
    env.RABBITMQ.EXCHANGES.EVENTS,
    env.RABBITMQ.ROUTING_KEYS.TICKET_ISSUED,
    Buffer.from(JSON.stringify(event)),
    { persistent: true, contentType: 'application/json' }
  );
  await channel.waitForConfirms();
  await channel.close();
  await connection.close();
};

const waitForPushHistory = async (accessToken, eventId) => {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const history = await request('/api/v1/notifications?channel=PUSH&limit=20', { token: accessToken });
    assert.equal(history.response.status, 200, JSON.stringify(history.body));
    const match = history.body.data.notifications.find((notification) =>
      notification.channel === 'PUSH' && notification.status === 'SENT'
    );
    if (match) return match;
    await delay(250);
  }
  throw new Error(`PUSH history was not persisted for event ${eventId}`);
};

const suffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const emailA = `phase6-a-${suffix}@example.com`;
const emailB = `phase6-b-${suffix}@example.com`;
let socketA;
let socketB;

try {
  const userIdA = await register(emailA, 'Phase Six A');
  const userIdB = await register(emailB, 'Phase Six B');

  const pendingToken = signAccessToken({
    userId: userIdB,
    email: emailB,
    role: 'PASSENGER',
    roles: ['PASSENGER'],
    jti: crypto.randomUUID()
  });
  await expectConnectionRejected(pendingToken);

  const credentialsA = await activateAndLogin(emailA);
  const credentialsB = await activateAndLogin(emailB);
  await expectConnectionRejected(`${credentialsB.accessToken.slice(0, -1)}x`);

  socketA = await connectSocket(credentialsA.accessToken);
  socketB = await connectSocket(credentialsB.accessToken);

  const eventId = crypto.randomUUID();
  const event = {
    eventId,
    eventType: 'TicketIssued',
    eventVersion: 1,
    occurredAt: new Date().toISOString(),
    producer: 'phase6-gateway-e2e',
    sagaId: crypto.randomUUID(),
    correlationId: crypto.randomUUID(),
    payload: {
      bookingId: crypto.randomUUID(),
      userId: userIdA,
      paymentId: crypto.randomUUID(),
      tickets: [{
        ticketId: crypto.randomUUID(),
        seatId: crypto.randomUUID(),
        pnrCode: 'P6E2E1',
        qrCode: 'secret-qr-value',
        cabinClass: 'ECONOMY'
      }]
    }
  };

  let userBReceived = false;
  let userAReceivedCount = 0;
  socketB.on('notification', () => { userBReceived = true; });
  const notification = new Promise((resolve) => socketA.once('notification', (payload) => {
    userAReceivedCount += 1;
    resolve(payload);
  }));

  await publishTicketIssued(event);
  const payload = await Promise.race([
    notification,
    delay(15000).then(() => { throw new Error('Owner did not receive the Socket.IO notification'); })
  ]);
  await delay(500);

  assert.equal(payload.eventId, eventId);
  assert.equal(payload.status, 'SENT');
  assert.equal(payload.bookingId, event.payload.bookingId);
  assert.equal(payload.qrCode, undefined);
  assert.equal(payload.email, undefined);
  assert.equal(payload.providerResponse, undefined);
  assert.equal(userBReceived, false);

  const pushLog = await waitForPushHistory(credentialsA.accessToken, eventId);
  assert.equal(pushLog.channel, 'PUSH');
  assert.equal(pushLog.status, 'SENT');

  await publishTicketIssued(event);
  await delay(750);
  assert.equal(userAReceivedCount, 1, 'A replay must not emit a second PUSH notification');

  const logout = await request('/api/v1/auth/logout', {
    method: 'POST',
    token: credentialsB.accessToken,
    body: JSON.stringify({ refreshToken: credentialsB.refreshToken })
  });
  assert.equal(logout.response.status, 204, JSON.stringify(logout.body));
  socketB.close();
  socketB = undefined;
  await expectConnectionRejected(credentialsB.accessToken);

  console.log(JSON.stringify({
    gatewaySocket: 'PASS',
    pendingRejected: 'PASS',
    forgedRejected: 'PASS',
    revokedRejected: 'PASS',
    roomIsolation: 'PASS',
    pushHistory: 'PASS',
    replayIdempotency: 'PASS'
  }));
} finally {
  socketA?.close();
  socketB?.close();
}
