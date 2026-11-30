import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { NotificationLog } from '../src/models/notificationLog.model.js';
import {
  USER_REGISTERED_ROUTING_KEY,
  validateUserRegisteredEvent
} from '../src/contracts/userRegistered.contract.js';
import {
  assertNotificationTopology,
  NOTIFICATION_RETRY_STAGES
} from '../src/config/rabbitmq.js';
import { env } from '../src/config/env.js';

const contractUrl = new URL('../../../../shared/contracts/events/user-registered-v1.json', import.meta.url);
const ticketContractUrl = new URL('../../../../shared/contracts/events/saga-messages.json', import.meta.url);
const gatewayConfigUrl = new URL('../../../gateway/api-gateway/nginx.conf', import.meta.url);

const validEvent = {
  eventId: 'f547cc9c-f39a-4fd6-8e2e-69ff8e2cfa95',
  eventType: 'UserRegistered',
  eventVersion: 1,
  occurredAt: '2026-10-17T08:00:00.000Z',
  producer: 'identity-notification-service',
  correlationId: 'a0e37efd-3579-44af-8d3a-40f40e72d975',
  causationId: 'bd5b3f38-5bfc-4a35-a5ca-baf87ef43ccb',
  payload: { userId: '17e15c81-feac-45db-b203-5366c5aaa3ff' }
};

test('UserRegistered v1 JSON contract and runtime validator agree', async () => {
  const contract = JSON.parse(await readFile(contractUrl, 'utf8'));
  assert.equal(contract['x-routing-key'], USER_REGISTERED_ROUTING_KEY);
  assert.equal(contract.properties.eventType.const, 'UserRegistered');
  assert.equal(contract.properties.eventVersion.const, 1);
  assert.deepEqual(contract.properties.payload.required, ['userId']);
  assert.deepEqual(validateUserRegisteredEvent(validEvent), validEvent);

  assert.throws(() => validateUserRegisteredEvent({ ...validEvent, eventVersion: '1.0' }));
  assert.throws(() => validateUserRegisteredEvent({ ...validEvent, payload: { ...validEvent.payload, email: 'untrusted@example.com' } }));
  assert.throws(() => validateUserRegisteredEvent({ ...validEvent, sagaId: validEvent.eventId }));
});

test('TicketIssued v1 payload remains unchanged and contains no invented journey fields', async () => {
  const contract = JSON.parse(await readFile(ticketContractUrl, 'utf8'));
  const ticket = contract.$defs.TicketIssued.allOf[1].properties.payload.properties.tickets.items;
  assert.deepEqual(ticket.required, ['ticketId', 'seatId', 'pnrCode', 'qrCode']);
  assert.deepEqual(Object.keys(ticket.properties).sort(), [
    'cabinClass', 'pnrCode', 'qrCode', 'seatId', 'ticketId'
  ]);
  assert.equal(ticket.properties.flightNumber, undefined);
  assert.equal(ticket.properties.seatNumber, undefined);
});

test('notification_logs has event/channel idempotency index', () => {
  assert.equal(NotificationLog.schema.path('event_id').isRequired, true);
  assert.deepEqual(NotificationLog.schema.path('channel').enumValues, ['EMAIL', 'SMS', 'PUSH']);
  const index = NotificationLog.schema.indexes().find(([keys]) => keys.event_id === 1 && keys.channel === 1);
  assert.ok(index);
  assert.equal(index[1].unique, true);
});

test('RabbitMQ topology declares all bindings, retry delays and final DLQ', async () => {
  const calls = [];
  const channel = {
    assertExchange: async (...args) => calls.push(['exchange', ...args]),
    assertQueue: async (...args) => calls.push(['queue', ...args]),
    bindQueue: async (...args) => calls.push(['binding', ...args]),
    unbindQueue: async (...args) => calls.push(['unbinding', ...args])
  };
  await assertNotificationTopology(channel);

  const mainBindings = calls
    .filter(([kind, queue]) => kind === 'binding' && queue === env.RABBITMQ.QUEUES.NOTIFICATION_EVENTS)
    .map(([, , , routingKey]) => routingKey);
  assert.ok(mainBindings.includes('identity.user.registered'));
  assert.ok(mainBindings.includes('ticket.issued'));
  assert.ok(mainBindings.includes('notification.campaign.send'));
  assert.ok(mainBindings.includes('payment.failed'));
  assert.ok(mainBindings.includes('flight.#'));
  assert.equal(calls.some(([kind, queue, exchange, routingKey]) =>
    kind === 'unbinding' && queue === env.RABBITMQ.QUEUES.NOTIFICATION_EVENTS &&
    exchange === env.RABBITMQ.EXCHANGES.EVENTS && routingKey === 'flight.status.changed'
  ), false);

  assert.deepEqual(NOTIFICATION_RETRY_STAGES.map(({ delayMs }) => delayMs), [5000, 30000, 120000]);
  for (const { queueKey, delayMs } of NOTIFICATION_RETRY_STAGES) {
    const declaration = calls.find(([kind, queue]) => kind === 'queue' && queue === env.RABBITMQ.QUEUES[queueKey]);
    assert.equal(declaration[2].arguments['x-message-ttl'], delayMs);
  }
  assert.ok(calls.some(([kind, queue, exchange, key]) =>
    kind === 'binding' && queue === 'dead.letter.queue' && exchange === 'aero.dlx' && key === 'dead-letter.*'
  ));
});

test('Gateway proxies Socket.IO with HTTP upgrade headers', async () => {
  const nginx = await readFile(gatewayConfigUrl, 'utf8');
  const block = nginx.match(/location \^~ \/socket\.io\/ \{([\s\S]*?)\n\s*\}/)?.[1] || '';
  assert.match(block, /proxy_set_header Upgrade \$http_upgrade;/);
  assert.match(block, /proxy_set_header Connection \$connection_upgrade;/);
  assert.match(block, /proxy_pass http:\/\/identity_service;/);
});
