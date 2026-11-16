import './helpers/test-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { ActivityLogRepository } from '../src/repositories/activityLog.repository.js';
import { NotificationCampaignRepository } from '../src/repositories/notificationCampaign.repository.js';
import { NotificationService } from '../src/services/notification/notification.service.js';
import { createDependencyChecker } from '../src/config/dependency-health.js';
import { createApp } from '../src/server.js';
import {
  FakeActivityLogRepository,
  FakeNotificationCampaignRepository,
  FakeNotificationLogRepository,
  FakeTokenRepository,
  FakeUserRepository
} from './helpers/fake.repositories.js';
import { AuthService } from '../src/services/auth/auth.service.js';
import { UserService } from '../src/services/rbac/user.service.js';

const createCampaignModel = () => {
  const documents = new Map();
  const clone = (value) => (value == null ? value : structuredClone(value));
  return {
    documents,
    async create(data) {
      const stored = { ...clone(data), created_at: new Date(), updated_at: new Date() };
      documents.set(data.campaign_id, stored);
      return { toObject: () => clone(stored) };
    },
    findOne(query) {
      return { lean: async () => clone(documents.get(query.campaign_id) || null) };
    },
    findOneAndUpdate(query, update) {
      return {
        lean: async () => {
          const current = documents.get(query.campaign_id);
          if (!current || (query.status && current.status !== query.status)) return null;
          Object.assign(current, clone(update.$set || {}), { updated_at: new Date() });
          for (const key of Object.keys(update.$unset || {})) delete current[key];
          return clone(current);
        }
      };
    }
  };
};

test('campaigns survive repository recreation and queue only after publisher confirm', async () => {
  const model = createCampaignModel();
  const firstRepository = new NotificationCampaignRepository(model);
  await firstRepository.create({
    campaignId: 'be7fe9a4-3138-468e-aaac-9e101cacbf86',
    template: 'TEST',
    channels: ['EMAIL'],
    scheduledAt: new Date().toISOString()
  });

  const restartedRepository = new NotificationCampaignRepository(model);
  const calls = [];
  const service = new NotificationService(
    new FakeNotificationLogRepository(),
    restartedRepository,
    async () => {
      calls.push('confirmed');
      assert.equal(model.documents.values().next().value.status, 'SCHEDULED');
    }
  );

  const result = await service.sendCampaign('be7fe9a4-3138-468e-aaac-9e101cacbf86');
  assert.equal(result.status, 'QUEUED');
  assert.deepEqual(calls, ['confirmed']);
  assert.equal(model.documents.values().next().value.status, 'QUEUED');
});

test('publisher failure returns 503, records internal error and keeps campaign scheduled', async () => {
  const campaigns = new FakeNotificationCampaignRepository();
  const created = await campaigns.create({
    campaignId: 'a70f078f-2af3-4b5d-b635-089ec9bab55a',
    template: 'TEST', channels: ['EMAIL'], scheduledAt: new Date().toISOString()
  });
  const service = new NotificationService(
    new FakeNotificationLogRepository(), campaigns, async () => { throw new Error('broker offline'); }
  );

  await assert.rejects(
    service.sendCampaign(created.campaignId),
    (error) => error.statusCode === 503 && error.code === 'SERVICE_UNAVAILABLE'
  );
  const stored = await campaigns.findByCampaignId(created.campaignId);
  assert.equal(stored.status, 'SCHEDULED');
  assert.match(stored.lastEnqueueError.message, /broker offline/);
});

test('activity log is append-only, redacts sensitive metadata and propagates Mongo errors', async () => {
  let captured;
  const repository = new ActivityLogRepository({
    async create(value) { captured = value; return value; }
  });
  await repository.create({
    actorId: 'actor', actorRole: 'ADMIN', action: 'TEST', targetEntity: 'USER', targetId: 'target',
    metadata: { changedFields: ['email'], password: 'bad', nested: { otp: '123456', safe: true } }
  });
  assert.equal(captured.metadata.password, undefined);
  assert.deepEqual(captured.metadata.nested, { safe: true });
  assert.equal(typeof repository.update, 'undefined');
  assert.equal(typeof repository.delete, 'undefined');

  const failing = new ActivityLogRepository({ create: async () => { throw new Error('mongo down'); } });
  await assert.rejects(failing.create({}), /mongo down/);
});

test('registration and user mutations create safe audit events', async () => {
  const users = new FakeUserRepository();
  const tokens = new FakeTokenRepository();
  const audit = new FakeActivityLogRepository();
  const tokenServiceStub = {};
  const googleStub = {};
  const eventId = '7e89cc36-023e-4dda-bec7-bec0cbd0a358';
  const auth = new AuthService(users, tokens, tokenServiceStub, googleStub, audit, async (userId) => ({
    eventId,
    payload: { userId }
  }));
  const registered = await auth.register({
    email: 'audit@example.com', password: 'Password123!', fullName: 'Audit User',
    identityDocument: 'SECRET-DOCUMENT'
  });
  const verificationToken = await tokens.getOrCreateEmailVerificationToken(
    eventId,
    'phase2-verification-token',
    { userId: registered.user.id, email: registered.user.email },
    86400
  );
  await auth.verifyEmail({ token: verificationToken });
  const sentOtps = [];
  const service = new UserService(users, tokens, audit, {
    async sendEmailChangeOtp(payload) {
      sentOtps.push(payload);
      return { messageId: 'phase2-otp' };
    }
  });
  await service.updateProfile(
    registered.user.id,
    { phone: '0900000000', identityDocument: 'NEW-SECRET' },
    { userId: registered.user.id, role: 'PASSENGER' }
  );
  await service.changePassword(
    registered.user.id,
    { currentPassword: 'Password123!', newPassword: 'NewPassword123!' },
    { userId: registered.user.id, role: 'PASSENGER' }
  );
  await service.requestChangeEmail(
    registered.user.id,
    { newEmail: 'changed@example.com', currentPassword: 'NewPassword123!' },
    { userId: registered.user.id, role: 'PASSENGER' }
  );
  const emailChange = await tokens.getEmailVerificationToken(`email_change:${registered.user.id}`);
  await service.verifyEmailChange(
    registered.user.id,
    { otp: emailChange.otp },
    { userId: registered.user.id, role: 'PASSENGER' }
  );
  await service.updateUserRole(
    registered.user.id,
    { role: 'GATE_AGENT' },
    { userId: 'admin-id', role: 'ADMIN' }
  );
  await service.updateUserStatus(
    registered.user.id,
    { status: 'SUSPENDED' },
    { userId: 'admin-id', role: 'ADMIN' }
  );
  await service.deleteUser(registered.user.id, { userId: 'admin-id', role: 'ADMIN' });

  assert.deepEqual(audit.logs.map(({ action }) => action), [
    'USER_REGISTERED',
    'EMAIL_VERIFIED',
    'PROFILE_UPDATED',
    'PASSWORD_CHANGED',
    'EMAIL_CHANGE_REQUESTED',
    'EMAIL_CHANGED',
    'USER_ROLE_CHANGED',
    'USER_STATUS_CHANGED',
    'USER_DELETED'
  ]);
  const serialized = JSON.stringify(audit.logs);
  assert.doesNotMatch(serialized, /Password123|SECRET-DOCUMENT|NEW-SECRET/);
});

test('/health is liveness-only while /ready reflects mandatory dependencies', async () => {
  const readyApp = createApp({ readinessCheck: async () => ({
    ready: true, dependencies: { postgresql: { status: 'UP' } }
  }) });
  assert.equal((await request(readyApp).get('/health')).status, 200);
  assert.equal((await request(readyApp).get('/ready')).status, 200);

  const unavailableApp = createApp({ readinessCheck: async () => ({
    ready: false, dependencies: { rabbitmq: { status: 'DOWN', reason: 'offline' } }
  }) });
  const response = await request(unavailableApp).get('/ready');
  assert.equal(response.status, 503);
  assert.equal(response.body.error.code, 'SERVICE_UNAVAILABLE');
});

test('dependency checker fails closed when any real probe fails or times out', async () => {
  const check = createDependencyChecker({
    postgresql: async () => true,
    mongodb: async () => { throw new Error('mongo unavailable'); }
  }, 25);
  const result = await check();
  assert.equal(result.ready, false);
  assert.equal(result.dependencies.postgresql.status, 'UP');
  assert.equal(result.dependencies.mongodb.status, 'DOWN');
});
