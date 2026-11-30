import './helpers/test-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { AuthService } from '../src/services/auth/auth.service.js';
import { UserService } from '../src/services/rbac/user.service.js';
import { CampaignService } from '../src/services/notification/campaign.service.js';
import { ETicketService, resolveUnicodeFontPair } from '../src/services/notification/eticket.service.js';
import { LoyaltyInternalClient } from '../src/clients/loyalty.client.js';
import {
  FakeActivityLogRepository,
  FakeNotificationCampaignRepository,
  FakeNotificationLogRepository,
  FakeTokenRepository,
  FakeUserRepository
} from './helpers/fake.repositories.js';

test('Google OAuth emits UserRegistered only for brand new users and rolls back on publish error', async () => {
  const users = new FakeUserRepository();
  const tokens = new FakeTokenRepository();
  const activity = new FakeActivityLogRepository();
  const published = [];
  const tokenService = {
    async generateTokenPair(user) {
      return { accessToken: `acc-${user.id}`, refreshToken: `ref-${user.id}` };
    }
  };
  const googleService = {
    async verifyIdToken(token) {
      if (token === 'new-user') {
        return { googleId: 'g-new', email: 'new.google@aero.vn', fullName: 'Nguyễn Văn Mới', emailVerified: true };
      }
      if (token === 'fail-user') {
        return { googleId: 'g-fail', email: 'fail.google@aero.vn', fullName: 'Nguyễn Thất Bại', emailVerified: true };
      }
      return { googleId: 'g-existing', email: 'existing.google@aero.vn', fullName: 'Existing Google', emailVerified: true };
    }
  };
  await users.create({
    email: 'existing.google@aero.vn',
    full_name: 'Existing Google',
    google_id: 'g-existing',
    role: 'PASSENGER',
    status: 'ACTIVE',
    email_verified_at: new Date().toISOString()
  });

  const service = new AuthService(users, tokens, tokenService, googleService, activity, async (userId) => {
    if ((await users.findById(userId))?.google_id === 'g-fail') {
      throw new Error('RabbitMQ down');
    }
    published.push(userId);
    return { eventId: crypto.randomUUID(), payload: { userId } };
  });

  const existingLogin = await service.googleLogin({ idToken: 'existing' });
  assert.equal(published.length, 0);
  assert.ok(existingLogin.accessToken);

  const newLogin = await service.googleLogin({ idToken: 'new-user' });
  assert.equal(published.length, 1);
  assert.equal(published[0], newLogin.user.id);

  await assert.rejects(() => service.googleLogin({ idToken: 'fail-user' }), (err) => err.statusCode === 503);
  assert.equal(await users.findByEmail('fail.google@aero.vn'), null);
});

test('UserService invalid status transition returns 409 INVALID_STATUS_TRANSITION', async () => {
  const users = new FakeUserRepository();
  const tokens = new FakeTokenRepository();
  const activity = new FakeActivityLogRepository();
  const user = await users.create({
    email: 'status.test@aero.vn',
    full_name: 'Status Test',
    role: 'PASSENGER',
    status: 'PENDING_VERIFICATION'
  });
  const service = new UserService(users, tokens, activity);
  await service.updateUserStatus(user.id, { status: 'ACTIVE' }, { userId: user.id, role: 'ADMIN' });

  await assert.rejects(
    () => service.updateUserStatus(user.id, { status: 'PENDING_VERIFICATION' }, { userId: user.id, role: 'ADMIN' }),
    (err) => err.statusCode === 409 && err.code === 'INVALID_STATUS_TRANSITION'
  );
});

test('CampaignService resolves Loyalty tiers audience via internal client and sends EMAIL', async () => {
  const campaigns = new FakeNotificationCampaignRepository();
  const notifications = new FakeNotificationLogRepository();
  const users = new FakeUserRepository();
  const uGold = await users.create({ email: 'gold@aero.vn', full_name: 'Gold Member', role: 'PASSENGER', status: 'ACTIVE' });
  const uSilver = await users.create({ email: 'silver@aero.vn', full_name: 'Silver Member', role: 'PASSENGER', status: 'ACTIVE' });
  const seeded = [uGold, uSilver];
  users.findCampaignRecipients = async ({ userIds = [], roles = [] } = {}) => {
    return seeded.filter((u) => userIds.includes(u.id) || roles.includes(u.role));
  };

  const campaignId = crypto.randomUUID();
  await campaigns.create({
    campaignId,
    template: 'GOLD_LOUNGE_PROMO',
    channels: ['EMAIL'],
    audience: { tiers: ['GOLD', 'DIAMOND'] },
    title: 'Ưu đãi hạng Vàng',
    data: { body: 'Chào mừng quý khách hạng Vàng' },
    status: 'QUEUED',
    scheduledAt: new Date().toISOString()
  });

  const sent = [];
  const service = new CampaignService({
    campaigns,
    notifications,
    users,
    email: {
      async sendCampaign(msg) {
        sent.push(msg);
        return { messageId: 'camp-1' };
      }
    },
    loyaltyClient: new LoyaltyInternalClient({
      baseUrl: 'http://loyalty-voucher-service:8084',
      internalSecret: 'secret',
      fetchImpl: async (url) => {
        assert.match(url, /tiers=GOLD/);
        assert.match(url, /tiers=DIAMOND/);
        return {
          ok: true,
          status: 200,
          async json() {
            return { success: true, data: { userIds: [uGold.id] } };
          }
        };
      }
    })
  });

  const result = await service.handle({ campaignId });
  assert.equal(result.sentCount, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, uGold.email);
  assert.notEqual(sent[0].to, uSilver.email);
});

test('ETicketService resolves Unicode font when present and generates valid Vietnamese PDF', async () => {
  const fonts = resolveUnicodeFontPair();
  // On Linux Docker (font-dejavu) or Windows dev (arial.ttf), a TrueType Unicode font is available.
  if (process.platform === 'win32' || process.platform === 'linux') {
    assert.ok(fonts.regular, 'Expected a Unicode TrueType font for Vietnamese PDF rendering');
  }
  const eTicket = new ETicketService();
  const { pdf, text } = await eTicket.render({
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
      userId: crypto.randomUUID(),
      paymentId: crypto.randomUUID(),
      tickets: [{ ticketId: crypto.randomUUID(), seatId: crypto.randomUUID(), pnrCode: 'VN2026', qrCode: 'qr-signed', cabinClass: 'BUSINESS' }]
    }
  }, { passengerName: 'Nguyễn Thị Ánh Dương' });

  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.match(text, /Nguyễn Thị Ánh Dương/);
});
