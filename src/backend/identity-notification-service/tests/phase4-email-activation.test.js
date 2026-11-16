import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { AuthService } from '../src/services/auth/auth.service.js';
import { EmailService } from '../src/services/notification/email.service.js';
import {
  NonRetryableNotificationError,
  UserRegisteredHandler,
  startUserRegisteredConsumer
} from '../src/events/userRegistered.consumer.js';
import { buildUserRegisteredEvent, publishUserRegistered } from '../src/events/userRegistered.publisher.js';
import env from '../src/config/env.js';
import {
  FakeActivityLogRepository,
  FakeNotificationLogRepository,
  FakeTokenRepository,
  FakeUserRepository
} from './helpers/fake.repositories.js';

const makeEvent = (userId) => buildUserRegisteredEvent(userId, {
  correlationId: crypto.randomUUID(),
  causationId: crypto.randomUUID()
});

test('UserRegistered publisher emits the validated v1 contract and awaits confirm', async () => {
  const userId = crypto.randomUUID();
  let release;
  const confirmed = new Promise((resolve) => { release = resolve; });
  let published;
  let settled = false;
  const publishing = publishUserRegistered(userId, {}, async (routingKey, event) => {
    published = { routingKey, event };
    await confirmed;
  }).then((result) => { settled = true; return result; });

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(settled, false);
  assert.equal(published.routingKey, 'identity.user.registered');
  assert.equal(published.event.eventType, 'UserRegistered');
  assert.equal(published.event.payload.userId, userId);
  release();
  assert.equal((await publishing).eventId, published.event.eventId);
});

test('registration publish failure returns 503 and leaves no usable user or token', async () => {
  const users = new FakeUserRepository();
  const tokens = new FakeTokenRepository();
  const auth = new AuthService(
    users,
    tokens,
    {},
    {},
    new FakeActivityLogRepository(),
    async () => { throw new Error('broker offline'); }
  );

  await assert.rejects(
    auth.register({ email: 'rollback@example.com', password: 'Password123!', fullName: 'Rollback' }),
    (error) => error.statusCode === 503 && error.code === 'SERVICE_UNAVAILABLE'
  );
  assert.equal(await users.findByEmail('rollback@example.com'), null);
  assert.equal([...tokens.records.keys()].some((key) => key.startsWith('verify:')), false);
});

test('activation delivery reuses token on retry and replay after SENT is idempotent', async () => {
  const users = new FakeUserRepository();
  const tokens = new FakeTokenRepository();
  const notifications = new FakeNotificationLogRepository();
  const user = await users.create({
    email: 'activation@example.com', full_name: 'Activation User', status: 'PENDING_VERIFICATION'
  });
  const event = makeEvent(user.id);
  const attemptedTokens = [];
  let attempts = 0;
  const email = {
    async sendAccountActivation(message) {
      attempts += 1;
      attemptedTokens.push(message.token);
      if (attempts === 1) throw new Error('SMTP temporarily unavailable');
      return { messageId: 'mailpit-message-id', response: '250 accepted' };
    }
  };
  const handler = new UserRegisteredHandler({ users, tokens, notifications, email });

  await assert.rejects(handler.handle(event), /SMTP temporarily unavailable/);
  const result = await handler.handle(event, { isRetry: true });
  const replay = await handler.handle(event);

  assert.equal(attempts, 2);
  assert.equal(attemptedTokens[0], attemptedTokens[1]);
  assert.equal(result.log.status, 'SENT');
  assert.equal(replay.duplicate, true);
  assert.equal((await notifications.findByEventAndChannel(event.eventId, 'EMAIL')).status, 'SENT');
  assert.equal(notifications.logs.size, 1);
});

test('concurrent duplicate delivery is claimed once before SMTP send', async () => {
  const users = new FakeUserRepository();
  const tokens = new FakeTokenRepository();
  const notifications = new FakeNotificationLogRepository();
  const user = await users.create({
    email: 'concurrent@example.com', full_name: 'Concurrent', status: 'PENDING_VERIFICATION'
  });
  const event = makeEvent(user.id);
  let sends = 0;
  let release;
  const blocked = new Promise((resolve) => { release = resolve; });
  const handler = new UserRegisteredHandler({
    users,
    tokens,
    notifications,
    email: {
      async sendAccountActivation() {
        sends += 1;
        await blocked;
        return { messageId: 'one' };
      }
    }
  });
  const first = handler.handle(event);
  await new Promise((resolve) => setImmediate(resolve));
  const duplicate = await handler.handle(event);
  assert.equal(duplicate.inProgress, true);
  release();
  await first;
  assert.equal(sends, 1);
});

test('activation template builds the configured token link without exposing it in provider metadata', async () => {
  let mail;
  const service = new EmailService(async (options) => {
    mail = options;
    return { messageId: 'id-1', response: '250 accepted', accepted: [options.to] };
  }, 'http://localhost:3000/verify-email');
  const result = await service.sendAccountActivation({
    to: 'person@example.com', fullName: '<Passenger>', token: 'token/value'
  });
  assert.match(mail.html, /token%2Fvalue/);
  assert.match(mail.html, /&lt;Passenger&gt;/);
  assert.deepEqual(result, { messageId: 'id-1', response: '250 accepted' });
  assert.equal(JSON.stringify(result).includes('token/value'), false);
});

test('verification token activates a pending user exactly once', async () => {
  const users = new FakeUserRepository();
  const tokens = new FakeTokenRepository();
  const user = await users.create({
    email: 'once@example.com', full_name: 'Once', status: 'PENDING_VERIFICATION'
  });
  const eventId = crypto.randomUUID();
  const token = await tokens.getOrCreateEmailVerificationToken(
    eventId,
    crypto.randomUUID(),
    { userId: user.id, email: user.email },
    86400
  );
  const auth = new AuthService(users, tokens, {}, {}, new FakeActivityLogRepository(), async () => ({}));
  const verified = await auth.verifyEmail({ token });
  assert.equal(verified.status, 'ACTIVE');
  await assert.rejects(auth.verifyEmail({ token }), { statusCode: 422 });
});

test('worker publishes transient failures through retry stages and dead-letters the final failure', async () => {
  let consumer;
  const acknowledgements = [];
  const channel = {
    async prefetch() {},
    async consume(_queue, callback) { consumer = callback; return { consumerTag: 'phase4-worker' }; },
    ack(message) { acknowledgements.push(['ack', message]); },
    nack(message, allUpTo, requeue) { acknowledgements.push(['nack', allUpTo, requeue, message]); },
    async cancel() {}
  };
  const retries = [];
  const failed = [];
  const handler = {
    async handle() { throw new Error('SMTP down'); },
    async markFailed(event, error) { failed.push({ event, error }); }
  };
  await startUserRegisteredConsumer({
    channel,
    handler,
    retryPublisher: async (...args) => { retries.push(args); }
  });

  const event = makeEvent(crypto.randomUUID());
  const message = (retryCount) => ({
    content: Buffer.from(JSON.stringify(event)),
    fields: { routingKey: retryCount ? env.RABBITMQ.ROUTING_KEYS.RETRY_RETURN : 'identity.user.registered' },
    properties: { headers: { 'x-notification-retry-count': retryCount } }
  });
  for (let retryCount = 0; retryCount < env.NOTIFICATION_WORKER.MAX_RETRIES; retryCount += 1) {
    await consumer(message(retryCount));
  }
  assert.deepEqual(
    retries.map((args) => args[1]),
    [
      env.RABBITMQ.ROUTING_KEYS.RETRY_5S,
      env.RABBITMQ.ROUTING_KEYS.RETRY_30S,
      env.RABBITMQ.ROUTING_KEYS.RETRY_120S
    ]
  );
  assert.deepEqual(
    retries.map((args) => args[3].headers['x-notification-retry-count']),
    [1, 2, 3]
  );
  assert.equal(acknowledgements.filter(([action]) => action === 'ack').length, 3);

  await consumer(message(env.NOTIFICATION_WORKER.MAX_RETRIES));
  assert.equal(failed.length, 1);
  assert.deepEqual(acknowledgements.at(-1).slice(0, 3), ['nack', false, false]);
});

test('invalid UserRegistered event is rejected without sending mail', async () => {
  let sent = false;
  const handler = new UserRegisteredHandler({
    users: new FakeUserRepository(),
    tokens: new FakeTokenRepository(),
    notifications: new FakeNotificationLogRepository(),
    email: { async sendAccountActivation() { sent = true; } }
  });
  await assert.rejects(
    handler.handle({ eventType: 'UserRegistered', payload: {} }),
    NonRetryableNotificationError
  );
  assert.equal(sent, false);
});

test('later-phase events are preserved in DLQ without stopping the registration consumer', async () => {
  let consumer;
  const nacks = [];
  const channel = {
    async prefetch() {},
    async consume(_queue, callback) { consumer = callback; return { consumerTag: 'worker' }; },
    ack() {},
    nack(_message, allUpTo, requeue) { nacks.push([allUpTo, requeue]); },
    async cancel() {}
  };
  await startUserRegisteredConsumer({
    channel,
    handler: { async handle() { assert.fail('Later-phase event must not be handled'); } },
    retryPublisher: async () => {}
  });
  await consumer({
    content: Buffer.from(JSON.stringify({ eventType: 'TicketIssued' })),
    fields: { routingKey: 'ticket.issued' },
    properties: { headers: {} }
  });
  assert.deepEqual(nacks, [[false, false]]);
});
