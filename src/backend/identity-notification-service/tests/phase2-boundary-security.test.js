import './helpers/test-env.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { env } from '../src/config/env.js';
import { JWT_CONFIG, signAccessToken, verifyAccessToken } from '../src/config/jwt.js';
import { issueAuthCookies, validateCsrf } from '../src/security/auth-session.js';
import { createApp } from '../src/server.js';
import { authService } from '../src/services/auth/auth.service.js';
import { GoogleOAuthService } from '../src/services/auth/google-oauth.service.js';
import { installTestRepositories } from './helpers/fake.repositories.js';

test('browser session cookies are HttpOnly, Secure, SameSite and CSRF protected', () => {
  const originalSecure = env.AUTH_COOKIE.SECURE;
  env.AUTH_COOKIE.SECURE = true;
  const cookies = [];
  const response = { cookie: (name, value, options) => cookies.push({ name, value, options }) };
  issueAuthCookies(response, { accessToken: 'access-secret', refreshToken: 'refresh-secret' });
  env.AUTH_COOKIE.SECURE = originalSecure;

  const access = cookies.find((cookie) => cookie.name === 'aero_access_token');
  const refresh = cookies.find((cookie) => cookie.name === 'aero_refresh_token');
  const csrf = cookies.find((cookie) => cookie.name === 'aero_csrf_token');
  assert.equal(access.options.httpOnly, true);
  assert.equal(refresh.options.httpOnly, true);
  assert.equal(access.options.secure, true);
  assert.equal(access.options.sameSite, 'lax');
  assert.equal(csrf.options.httpOnly, false);
  const request = { headers: { cookie: `aero_csrf_token=${csrf.value}`, 'x-csrf-token': csrf.value } };
  assert.equal(validateCsrf(request), true);
  request.headers['x-csrf-token'] = 'attacker-value';
  assert.equal(validateCsrf(request), false);
});

test('RS256 verification rejects expired access tokens', () => {
  const originalExpiry = JWT_CONFIG.ACCESS_EXPIRES_IN;
  JWT_CONFIG.ACCESS_EXPIRES_IN = -1;
  const token = signAccessToken({ userId: crypto.randomUUID(), email: 'expired@example.com', role: 'PASSENGER', jti: crypto.randomUUID() });
  JWT_CONFIG.ACCESS_EXPIRES_IN = originalExpiry;
  assert.throws(() => verifyAccessToken(token), { name: 'TokenExpiredError' });
});

test('gateway strips spoofable headers, blocks internal routes and never accepts URL tokens', async () => {
  const nginx = await readFile('../../gateway/api-gateway/nginx.conf', 'utf8');
  const proxy = await readFile('../../gateway/api-gateway/proxy_params.conf', 'utf8');
  assert.match(nginx, /location \^~ \/api\/v1\/internal\/ \{ return 404; \}/);
  assert.match(nginx, /_auth_verify_admin/);
  assert.doesNotMatch(nginx, /query_token|ngrok-free|aero_admin_token/);
  for (const header of ['X-User-Id', 'X-User-Roles', 'X-Internal-Service', 'X-Internal-Secret']) {
    assert.match(proxy, new RegExp(`proxy_set_header ${header} "";`));
  }
});

test('OAuth callback uses the configured client URL without token query parameters', async () => {
  const controller = await readFile('src/controllers/auth.controller.js', 'utf8');
  assert.doesNotMatch(controller, /headers\.referer|accessToken=|refreshToken=/);
  assert.match(controller, /\?auth=success/);
});

test('frontends contain no persistent or URL JWT transport', async () => {
  const files = [
    '../../frontend/web-client/src/api/axiosClient.js',
    '../../frontend/web-client/src/stores/useAuthStore.js',
    '../../frontend/web-admin/src/api/axiosClient.js',
    '../../frontend/web-admin/src/stores/useAuthStore.js',
    '../../frontend/web-admin/src/components/layout/Sidebar.jsx',
  ];
  const source = (await Promise.all(files.map((file) => readFile(file, 'utf8')))).join('\n');
  assert.doesNotMatch(source, /localStorage\.(?:getItem|setItem)\([^)]*token/i);
  assert.doesNotMatch(source, /[?&]token=|aero_admin_token/);
});

const extractCookie = (response, name) => {
  const entry = response.headers['set-cookie']?.find((value) => value.startsWith(`${name}=`));
  return entry ? entry.split(';', 1)[0].slice(name.length + 1) : null;
};

test('HTTP security regressions: CSRF, expired/HS256 JWT, role escalation, CORS and OAuth open redirect', async () => {
  const { userRepository } = installTestRepositories();
  const app = createApp({
    readinessCheck: async () => ({ ready: true, dependencies: { postgresql: { status: 'UP' } } })
  });

  const passwordHash = await bcrypt.hash('SecurityTest!123', 12);
  const passenger = await userRepository.create({
    id: crypto.randomUUID(),
    email: 'sec-passenger@aero.vn',
    password_hash: passwordHash,
    full_name: 'Passenger Security',
    role: 'PASSENGER',
    status: 'ACTIVE',
    email_verified_at: new Date().toISOString()
  });
  const admin = await userRepository.create({
    id: crypto.randomUUID(),
    email: 'sec-admin@aero.vn',
    password_hash: passwordHash,
    full_name: 'Admin Security',
    role: 'ADMIN',
    status: 'ACTIVE',
    email_verified_at: new Date().toISOString()
  });

  // 1. Cookie auth CSRF enforcement on HTTP mutations + Gateway X-Original-Method forwarding
  const loginRes = await request(app).post('/api/v1/auth/login').send({
    email: passenger.email,
    password: 'SecurityTest!123'
  });
  assert.equal(loginRes.status, 200);
  const accessCookie = extractCookie(loginRes, 'aero_access_token');
  const csrfCookie = extractCookie(loginRes, 'aero_csrf_token');
  assert.ok(accessCookie && csrfCookie);

  const noCsrfPatch = await request(app)
    .patch('/api/v1/users/me')
    .set('Cookie', [`aero_access_token=${accessCookie}`, `aero_csrf_token=${csrfCookie}`])
    .send({ fullName: 'Blocked Without Csrf' });
  assert.equal(noCsrfPatch.status, 403);
  assert.equal(noCsrfPatch.body.error?.code, 'CSRF_VALIDATION_FAILED');

  const gatewayPostVerifyNoCsrf = await request(app)
    .get('/api/v1/auth/verify')
    .set('Authorization', `Bearer ${accessCookie}`)
    .set('Cookie', [`aero_access_token=${accessCookie}`, `aero_csrf_token=${csrfCookie}`])
    .set('X-Original-Method', 'POST');
  assert.equal(gatewayPostVerifyNoCsrf.status, 403);
  assert.equal(gatewayPostVerifyNoCsrf.body.error?.code, 'CSRF_VALIDATION_FAILED');

  const gatewayPatchNoCsrf = await request(app)
    .patch('/api/v1/users/me')
    .set('Authorization', `Bearer ${accessCookie}`)
    .set('Cookie', [`aero_access_token=${accessCookie}`, `aero_csrf_token=${csrfCookie}`])
    .send({ fullName: 'Blocked Gateway Bearer Mirror Without Csrf' });
  assert.equal(gatewayPatchNoCsrf.status, 403);
  assert.equal(gatewayPatchNoCsrf.body.error?.code, 'CSRF_VALIDATION_FAILED');

  const validCsrfPatch = await request(app)
    .patch('/api/v1/users/me')
    .set('Cookie', [`aero_access_token=${accessCookie}`, `aero_csrf_token=${csrfCookie}`])
    .set('X-CSRF-Token', csrfCookie)
    .send({ fullName: 'Updated With Csrf' });
  assert.equal(validCsrfPatch.status, 200);
  assert.equal(validCsrfPatch.body.data?.fullName, 'Updated With Csrf');

  // 2. Expired RS256 token & forged HS256 token over HTTP
  const originalExpiry = JWT_CONFIG.ACCESS_EXPIRES_IN;
  JWT_CONFIG.ACCESS_EXPIRES_IN = -5;
  const expiredToken = signAccessToken({
    userId: passenger.id, email: passenger.email, role: 'PASSENGER', jti: crypto.randomUUID()
  });
  JWT_CONFIG.ACCESS_EXPIRES_IN = originalExpiry;
  const expiredVerify = await request(app)
    .get('/api/v1/auth/verify')
    .set('Authorization', `Bearer ${expiredToken}`);
  assert.equal(expiredVerify.status, 401);
  assert.equal(expiredVerify.body.error?.code, 'TOKEN_EXPIRED');

  const hs256Forged = jwt.sign(
    { sub: admin.id, userId: admin.id, role: 'ADMIN', roles: ['ADMIN'], jti: crypto.randomUUID() },
    'forged-hs256-secret',
    { algorithm: 'HS256', issuer: JWT_CONFIG.ISSUER, expiresIn: '15m' }
  );
  const hs256Verify = await request(app)
    .get('/api/v1/auth/verify')
    .set('Authorization', `Bearer ${hs256Forged}`);
  assert.equal(hs256Verify.status, 401);

  // 3. Role escalation prevention (verify/admin, register, profile update)
  const passengerAdminCheck = await request(app)
    .get('/api/v1/auth/verify/admin')
    .set('Authorization', `Bearer ${accessCookie}`);
  assert.equal(passengerAdminCheck.status, 403);
  assert.equal(passengerAdminCheck.body.error?.code, 'FORBIDDEN');

  const adminToken = signAccessToken({
    userId: admin.id, email: admin.email, role: 'ADMIN', roles: ['ADMIN'], jti: crypto.randomUUID()
  });
  const adminCheck = await request(app)
    .get('/api/v1/auth/verify/admin')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminCheck.status, 200);

  const registerEscalation = await request(app)
    .post('/api/v1/auth/register')
    .send({
      email: 'escalate@aero.vn',
      password: 'SecurityTest!123',
      fullName: 'Role Escalator',
      phone: '+84901112233',
      role: 'ADMIN'
    });
  assert.equal(registerEscalation.status, 400);

  const profileEscalation = await request(app)
    .patch('/api/v1/users/me')
    .set('Authorization', `Bearer ${accessCookie}`)
    .send({ role: 'ADMIN' });
  assert.equal(profileEscalation.status, 400);

  // 4. Strict CORS allowlist rejects untrusted / wildcard ngrok origins
  const deniedCors = await request(app)
    .get('/health')
    .set('Origin', 'https://evil.ngrok-free.dev');
  assert.equal(deniedCors.status, 403);
  assert.equal(deniedCors.headers['access-control-allow-origin'], undefined);

  const allowedCors = await request(app)
    .get('/health')
    .set('Origin', 'http://localhost:3000');
  assert.equal(allowedCors.status, 200);
  assert.equal(allowedCors.headers['access-control-allow-origin'], 'http://localhost:3000');

  // 5. Google OAuth open redirect prevention (ignores spoofed Referer/Origin/redirect query)
  const originalGoogle = authService.googleOAuthService;
  const originalClientUrl = env.CLIENT_URL;
  env.CLIENT_URL = 'http://localhost';
  const mockGoogle = new GoogleOAuthService({
    CLIENT_ID: 'google-client-id',
    CLIENT_SECRET: 'google-client-secret',
    REDIRECT_URI: 'http://localhost/api/v1/auth/google/callback'
  });
  mockGoogle.exchangeCode = async (_code, { nonce }) => ({
    googleId: 'google-sec-sub',
    email: passenger.email,
    emailVerified: true,
    fullName: passenger.full_name,
    nonce
  });
  authService.googleOAuthService = mockGoogle;
  try {
    const startRes = await request(app)
      .get('/api/v1/auth/google?redirect=https://evil.example/steal')
      .set('Referer', 'https://evil.example/phish')
      .set('X-Forwarded-Host', 'evil.example');
    assert.equal(startRes.status, 302);
    const oauthState = new URL(startRes.headers.location).searchParams.get('state');
    const oauthCookie = startRes.headers['set-cookie']?.find((c) => c.startsWith('aero_google_oauth='));
    assert.ok(oauthState && oauthCookie);

    const callbackRes = await request(app)
      .get(`/api/v1/auth/google/callback?code=valid-code&state=${oauthState}`)
      .set('Cookie', oauthCookie.split(';', 1)[0]);
    assert.equal(callbackRes.status, 302);
    assert.equal(callbackRes.headers.location, 'http://localhost/?auth=success');
    assert.doesNotMatch(callbackRes.headers.location, /evil\.example|accessToken|refreshToken/);
  } finally {
    authService.googleOAuthService = originalGoogle;
    env.CLIENT_URL = originalClientUrl;
  }
});
