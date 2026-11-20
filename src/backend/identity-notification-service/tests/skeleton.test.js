import './helpers/test-env.js';
import request from 'supertest';
import { createApp } from '../src/server.js';
import { signAccessToken } from '../src/config/jwt.js';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { installTestRepositories } from './helpers/fake.repositories.js';

async function runTests() {
  console.log('=== COMPREHENSIVE TESTING IDENTITY & NOTIFICATION API FRAMEWORK & MIDDLEWARES ===\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, name, res = null) {
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name}`);
      if (res) {
        console.error(`       Status: ${res.status}, Body:`, JSON.stringify(res.body));
      }
      failed++;
    }
  }

  // Khởi tạo in-memory repositories để test độc lập
  const { userRepository, tokenRepository, notificationLogRepository, emailService } = installTestRepositories();
  const app = createApp({
    readinessCheck: async () => ({ ready: true, dependencies: { postgresql: { status: 'UP' } } })
  });

  // Tokens with RFC 4122 compliant UUIDs
  const passengerUserId = crypto.randomUUID();
  const passengerHash = await bcrypt.hash('OldPassword!123', 12);
  await userRepository.create({
    id: passengerUserId,
    email: 'passenger@example.com',
    password_hash: passengerHash,
    full_name: 'Le Van B',
    role: 'PASSENGER',
    status: 'ACTIVE',
    email_verified_at: new Date().toISOString()
  });

  const targetUserId = crypto.randomUUID();
  await userRepository.create({
    id: targetUserId,
    email: 'target@example.com',
    role: 'PASSENGER',
    status: 'ACTIVE'
  });

  const passengerToken = signAccessToken({ userId: passengerUserId, email: 'passenger@example.com', role: 'PASSENGER', roles: ['PASSENGER'], jti: crypto.randomUUID() });

  const tokenToLogout = signAccessToken({ userId: crypto.randomUUID(), email: 'logout@example.com', role: 'PASSENGER', roles: ['PASSENGER'], jti: crypto.randomUUID() });

  const adminUserId = crypto.randomUUID();
  await userRepository.create({
    id: adminUserId,
    email: 'admin@aero.vn',
    role: 'ADMIN',
    status: 'ACTIVE'
  });

  const adminToken = signAccessToken({ userId: adminUserId, email: 'admin@aero.vn', role: 'ADMIN', roles: ['ADMIN'], jti: crypto.randomUUID() });

  // 1. Health & Readiness checks
  const resHealth = await request(app).get('/health');
  assert(resHealth.status === 200 && resHealth.body.data.status === 'UP', 'GET /health returns 200 UP', resHealth);

  const resReady = await request(app).get('/ready');
  assert(resReady.status === 200 && resReady.body.data.status === 'READY', 'GET /ready returns 200 READY', resReady);

  const resApiHealth = await request(app).get('/api/v1/health');
  assert(resApiHealth.status === 200 && resApiHealth.body.data.service === 'identity-notification-service', 'GET /api/v1/health returns 200', resApiHealth);

  // 2. 404 Route Not Found
  const resNotFound = await request(app).get('/api/v1/not-found-anywhere');
  assert(resNotFound.status === 404 && resNotFound.body.error.code === 'RESOURCE_NOT_FOUND', 'GET /api/v1/not-found-anywhere returns 404 RESOURCE_NOT_FOUND', resNotFound);

  // 3. Auth Routes
  // POST /register
  const resReg = await request(app).post('/api/v1/auth/register').send({
    email: 'newuser@example.com',
    password: 'SecurePassword!123',
    fullName: 'Le Van B',
    phone: '+84987654321',
    dateOfBirth: '1998-08-18'
  });
  assert(resReg.status === 201 && resReg.body.data.status === 'PENDING_VERIFICATION', 'POST /api/v1/auth/register returns 201 PENDING_VERIFICATION', resReg);

  // POST /verify-email
  const testUser = await userRepository.findByEmail('newuser@example.com');
  await tokenRepository.saveEmailVerificationToken('mock-verify-token-123', { userId: testUser.id, email: 'newuser@example.com' }, 86400);
  const resVerifyEmail = await request(app).post('/api/v1/auth/verify-email').send({ token: 'mock-verify-token-123' });
  assert(resVerifyEmail.status === 200 && resVerifyEmail.body.data.status === 'ACTIVE', 'POST /api/v1/auth/verify-email returns 200 ACTIVE', resVerifyEmail);

  const cookieValue = (response, name) => {
    const entry = response.headers['set-cookie']?.find((value) => value.startsWith(`${name}=`));
    return entry ? entry.split(';', 1)[0].slice(name.length + 1) : null;
  };

  // POST /login
  const resLogin = await request(app).post('/api/v1/auth/login').send({
    email: 'newuser@example.com',
    password: 'SecurePassword!123'
  });
  const loginRefreshCookie = cookieValue(resLogin, 'aero_refresh_token');
  const loginCsrfCookie = cookieValue(resLogin, 'aero_csrf_token');
  assert(resLogin.status === 200 && cookieValue(resLogin, 'aero_access_token') && loginRefreshCookie && loginCsrfCookie, 'POST /api/v1/auth/login returns 200 with HttpOnly cookies', resLogin);

  // POST /google
  const resGoogle = await request(app).post('/api/v1/auth/google').send({ authorizationCode: 'google-auth-code-123' });
  assert(resGoogle.status === 501 || resGoogle.status === 401, 'POST /api/v1/auth/google returns 501 or 401', resGoogle);

  // POST /refresh
  const resRefreshNoCsrf = await request(app).post('/api/v1/auth/refresh')
    .set('Cookie', [`aero_refresh_token=${loginRefreshCookie}`])
    .send({});
  assert(resRefreshNoCsrf.status === 403 && resRefreshNoCsrf.body.error?.code === 'CSRF_VALIDATION_FAILED', 'POST /api/v1/auth/refresh rejects missing CSRF token with 403', resRefreshNoCsrf);

  const resRefreshInvalid = await request(app).post('/api/v1/auth/refresh')
    .set('Cookie', [`aero_refresh_token=mock-refresh-token`, `aero_csrf_token=${loginCsrfCookie}`])
    .set('X-CSRF-Token', loginCsrfCookie)
    .send({});
  assert(resRefreshInvalid.status === 401 && resRefreshInvalid.body.error?.code === 'TOKEN_REVOKED', 'POST /api/v1/auth/refresh rejects invalid refresh token with 401', resRefreshInvalid);

  const resRefresh = await request(app).post('/api/v1/auth/refresh')
    .set('Cookie', [`aero_refresh_token=${loginRefreshCookie}`, `aero_csrf_token=${loginCsrfCookie}`])
    .set('X-CSRF-Token', loginCsrfCookie)
    .send({});
  assert(resRefresh.status === 200 && cookieValue(resRefresh, 'aero_access_token') && resRefresh.body.data.expiresIn === 900, 'POST /api/v1/auth/refresh returns 200 with rotated cookies', resRefresh);

  // GET /verify (Gateway auth subrequest)
  const resVerify = await request(app).get('/api/v1/auth/verify').set('Authorization', `Bearer ${passengerToken}`);
  assert(resVerify.status === 200 && resVerify.headers['x-user-id'] && resVerify.headers['x-user-roles'], 'GET /api/v1/auth/verify sets X-User-Id and X-User-Roles headers', resVerify);

  // 4. User Profile Routes (/api/v1/users/me)
  // GET /me
  const resGetMe = await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${passengerToken}`);
  assert(resGetMe.status === 200 && resGetMe.body.data.email, 'GET /api/v1/users/me returns 200 profile', resGetMe);

  // PATCH /me
  const resPatchMe = await request(app)
    .patch('/api/v1/users/me')
    .set('Authorization', `Bearer ${passengerToken}`)
    .send({ fullName: 'Le Van B Updated', phone: '+84999999999' });
  assert(resPatchMe.status === 200 && resPatchMe.body.data.fullName === 'Le Van B Updated', 'PATCH /api/v1/users/me returns 200 updated profile', resPatchMe);

  // POST /me/change-password
  const resChangePass = await request(app)
    .post('/api/v1/users/me/change-password')
    .set('Authorization', `Bearer ${passengerToken}`)
    .send({ currentPassword: 'OldPassword!123', newPassword: 'NewPassword!456' });
  assert(resChangePass.status === 204, 'POST /api/v1/users/me/change-password returns 204', resChangePass);

  // POST /me/change-email
  const resChangeEmail = await request(app)
    .post('/api/v1/users/me/change-email')
    .set('Authorization', `Bearer ${passengerToken}`)
    .send({ newEmail: 'newemail@example.com', currentPassword: 'NewPassword!456' });
  assert(resChangeEmail.status === 202 && resChangeEmail.body.data.maskedEmail, 'POST /api/v1/users/me/change-email returns 202 masked email', resChangeEmail);

  // POST /me/verify-email-change
  const resVerifyEmailChange = await request(app)
    .post('/api/v1/users/me/verify-email-change')
    .set('Authorization', `Bearer ${passengerToken}`)
    .send({ otp: emailService.sentEmailChangeOtps.at(-1)?.otp });
  assert(resVerifyEmailChange.status === 200 && resVerifyEmailChange.body.data.email, 'POST /api/v1/users/me/verify-email-change returns 200', resVerifyEmailChange);

  // 5. Admin User Management Routes (/api/v1/users)

  // GET /users (as Admin)
  const resGetUsers = await request(app).get('/api/v1/users?page=1&limit=10').set('Authorization', `Bearer ${adminToken}`);
  assert(resGetUsers.status === 200 && Array.isArray(resGetUsers.body.data.items), 'GET /api/v1/users (Admin) returns 200 with users list', resGetUsers);

  // GET /users/:userId (as Admin)
  const resGetUserById = await request(app).get(`/api/v1/users/${targetUserId}`).set('Authorization', `Bearer ${adminToken}`);
  assert(resGetUserById.status === 200 && resGetUserById.body.data.id === targetUserId, 'GET /api/v1/users/:userId (Admin) returns 200 user detail', resGetUserById);

  // PATCH /users/:userId/role (as Admin)
  const resPatchRole = await request(app)
    .patch(`/api/v1/users/${targetUserId}/role`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ role: 'PASSENGER', reason: 'Reset user role to passenger' });
  assert(resPatchRole.status === 200 && resPatchRole.body.data.role === 'PASSENGER', 'PATCH /api/v1/users/:userId/role (Admin) returns 200', resPatchRole);

  // PATCH /users/:userId/status (as Admin)
  const resPatchStatus = await request(app)
    .patch(`/api/v1/users/${targetUserId}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'SUSPENDED', reason: 'Security check' });
  assert(resPatchStatus.status === 200 && resPatchStatus.body.data.status === 'SUSPENDED', 'PATCH /api/v1/users/:userId/status (Admin) returns 200', resPatchStatus);

  // DELETE /users/:userId (as Admin)
  const resDeleteUser = await request(app).delete(`/api/v1/users/${targetUserId}`).set('Authorization', `Bearer ${adminToken}`);
  assert(resDeleteUser.status === 204, 'DELETE /api/v1/users/:userId (Admin) returns 204', resDeleteUser);

  // 6. Notification Routes (/api/v1/notifications)
  // GET /notifications
  const resGetNotifs = await request(app).get('/api/v1/notifications?page=1&limit=5').set('Authorization', `Bearer ${passengerToken}`);
  assert(resGetNotifs.status === 200 && Array.isArray(resGetNotifs.body.data.notifications), 'GET /api/v1/notifications returns 200 with list', resGetNotifs);

  // GET /notifications/:notificationId (Passenger - without providerResponse)
  const notifId = crypto.randomUUID();
  await notificationLogRepository.create({
    id: notifId,
    userId: passengerUserId,
    channel: 'EMAIL',
    template: 'TICKET_ISSUED',
    status: 'SENT',
    providerResponse: { messageId: 'mock-smtp-123' }
  });
  const resGetNotifPass = await request(app).get(`/api/v1/notifications/${notifId}`).set('Authorization', `Bearer ${passengerToken}`);
  assert(resGetNotifPass.status === 200 && resGetNotifPass.body.data.providerResponse === undefined, 'GET /api/v1/notifications/:id (Passenger) redacts providerResponse', resGetNotifPass);

  // GET /notifications/:notificationId (Admin - includes providerResponse)
  const resGetNotifAdmin = await request(app).get(`/api/v1/notifications/${notifId}`).set('Authorization', `Bearer ${adminToken}`);
  assert(resGetNotifAdmin.status === 200 && resGetNotifAdmin.body.data.providerResponse !== undefined, 'GET /api/v1/notifications/:id (Admin) includes providerResponse', resGetNotifAdmin);

  // POST /campaigns (Admin)
  const resCreateCampaign = await request(app)
    .post('/api/v1/notifications/campaigns')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      template: 'YEAR_END_2026',
      channels: ['EMAIL', 'SMS'],
      audience: { tiers: ['DIAMOND'] }
    });
  assert(resCreateCampaign.status === 201 && resCreateCampaign.body.data.status === 'SCHEDULED', 'POST /api/v1/notifications/campaigns (Admin) returns 201', resCreateCampaign);

  // POST /campaigns/:campaignId/send (Admin)
  const newCampId = resCreateCampaign.body.data.campaignId;
  const resSendCamp = await request(app)
    .post(`/api/v1/notifications/campaigns/${newCampId}/send`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert(resSendCamp.status === 202 && resSendCamp.body.data.status === 'QUEUED', 'POST /api/v1/notifications/campaigns/:id/send (Admin) returns 202', resSendCamp);

  // 7. Logout & Blacklist verification
  // POST /logout with tokenToLogout
  const resLogout = await request(app).post('/api/v1/auth/logout').set('Authorization', `Bearer ${tokenToLogout}`).send({});
  assert(resLogout.status === 204, 'POST /api/v1/auth/logout returns 204', resLogout);

  // Subsequent call with blacklisted token must fail with 401 TOKEN_REVOKED
  const resAfterLogout = await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${tokenToLogout}`);
  assert(resAfterLogout.status === 401 && resAfterLogout.body.error.code === 'TOKEN_REVOKED', 'Access with logged out token returns 401 TOKEN_REVOKED', resAfterLogout);

  console.log(`\n=== FINAL TEST SUMMARY: ${passed} passed, ${failed} failed ===`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
