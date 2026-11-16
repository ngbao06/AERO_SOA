import './helpers/test-env.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  JWT_CONFIG, signAccessToken, signRefreshToken,
  verifyAccessToken, verifyRefreshToken
} from '../src/config/jwt.js';
import { GoogleOAuthService } from '../src/services/auth/google-oauth.service.js';
import { TokenRepository } from '../src/repositories/token.repository.js';
import { AuthService } from '../src/services/auth/auth.service.js';
import {
  FakeActivityLogRepository,
  FakeTokenRepository,
  FakeUserRepository
} from './helpers/fake.repositories.js';

const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });

for (const algorithm of ['HS256', 'RS256']) {
  for (const audience of [undefined, '', 'aero-api']) {
    test(`${algorithm}: sign and verify token pair with audience ${JSON.stringify(audience)}`, () => {
      const original = { ...JWT_CONFIG };
      Object.assign(JWT_CONFIG, {
        USE_RS256: algorithm === 'RS256',
        ACCESS_SECRET: 'test-access-secret',
        REFRESH_SECRET: 'test-refresh-secret',
        ACCESS_PRIVATE_KEY: keys.privateKey,
        ACCESS_PUBLIC_KEY: keys.publicKey,
        REFRESH_PRIVATE_KEY: keys.privateKey,
        REFRESH_PUBLIC_KEY: keys.publicKey,
        ACCESS_EXPIRES_IN: '15m',
        REFRESH_EXPIRES_IN: '7d',
        AUDIENCE: audience
      });
      try {
        const access = signAccessToken({
          userId: 'test-user', email: 'test@example.com', role: 'PASSENGER', jti: 'test-jti'
        });
        const refresh = signRefreshToken({ userId: 'test-user', tokenId: 'test-token' });
        assert.equal(jwt.decode(access, { complete: true }).header.alg, algorithm);
        assert.equal(jwt.decode(refresh, { complete: true }).header.alg, algorithm);
        const accessClaims = verifyAccessToken(access);
        const refreshClaims = verifyRefreshToken(refresh);
        assert.equal(accessClaims.userId, 'test-user');
        assert.deepEqual(accessClaims.roles, ['PASSENGER']);
        assert.equal(accessClaims.exp - accessClaims.iat, 900);
        assert.equal(refreshClaims.exp - refreshClaims.iat, 604800);
        assert.equal(refreshClaims.tokenId, 'test-token');
        assert.equal(accessClaims.aud, audience || undefined);
        assert.equal(refreshClaims.aud, audience || undefined);
        if (audience) {
          JWT_CONFIG.AUDIENCE = 'other-api';
          assert.throws(() => verifyAccessToken(access), /audience invalid/);
          assert.throws(() => verifyRefreshToken(refresh), /audience invalid/);
        }
      } finally {
        Object.assign(JWT_CONFIG, original);
      }
    });
  }
}

test('Google: missing client ID rejects both flows before calling Google', async () => {
  const service = new GoogleOAuthService({ CLIENT_ID: ' ' });
  const expected = { statusCode: 501, code: 'GOOGLE_AUTH_NOT_CONFIGURED' };
  await assert.rejects(() => service.verifyIdToken('token'), expected);
  await assert.rejects(() => service.exchangeCode('code'), expected);
});

test('Google: ID token flow needs only client ID and verifies the audience', async () => {
  const service = new GoogleOAuthService({ CLIENT_ID: 'test.apps.googleusercontent.com' });
  service.client.verifyIdToken = async (options) => {
    assert.deepEqual(options, { idToken: 'id-token', audience: service.clientId });
    return { getPayload: () => ({ sub: 'google-user', email: 'user@example.com', email_verified: true }) };
  };
  assert.equal((await service.verifyIdToken('id-token')).googleId, 'google-user');
  await assert.rejects(() => service.exchangeCode('code'), {
    statusCode: 501, code: 'GOOGLE_AUTH_NOT_CONFIGURED'
  });
});

test('Google: configured code flow exchanges code and verifies returned ID token', async () => {
  const service = new GoogleOAuthService({
    CLIENT_ID: 'test.apps.googleusercontent.com',
    CLIENT_SECRET: 'test-secret', REDIRECT_URI: 'http://localhost/callback'
  });
  service.client.getToken = async (options) => {
    assert.deepEqual(options, { code: 'authorization-code', redirect_uri: 'http://localhost/callback' });
    return { tokens: { id_token: 'returned-id-token' } };
  };
  service.client.verifyIdToken = async ({ idToken, audience }) => {
    assert.equal(idToken, 'returned-id-token');
    assert.equal(audience, service.clientId);
    return { getPayload: () => ({ sub: 'google-user', email: 'user@example.com', email_verified: true }) };
  };
  assert.equal((await service.exchangeCode('authorization-code')).email, 'user@example.com');
});

test('Google: invalid credentials fail authentication', async () => {
  const service = new GoogleOAuthService({ CLIENT_ID: 'test.apps.googleusercontent.com' });
  service.client.verifyIdToken = async () => { throw new Error('Invalid token'); };
  await assert.rejects(() => service.verifyIdToken('invalid'), {
    statusCode: 401, code: 'AUTHENTICATION_REQUIRED'
  });
});

test('Google: PKCE verifier is sent in token exchange and nonce is verified', async () => {
  const service = new GoogleOAuthService({
    CLIENT_ID: 'test.apps.googleusercontent.com', CLIENT_SECRET: 'secret',
    REDIRECT_URI: 'http://localhost/api/v1/auth/google/callback'
  });
  const authorization = await service.createAuthorizationRequest();
  const url = new URL(authorization.url);
  assert.equal(url.searchParams.get('state'), authorization.state);
  assert.equal(url.searchParams.get('nonce'), authorization.nonce);
  service.client.getToken = async (options) => {
    assert.deepEqual(options, {
      code: 'code', codeVerifier: authorization.codeVerifier, redirect_uri: service.redirectUri
    });
    return { tokens: { id_token: 'id-token' } };
  };
  let nonce = authorization.nonce;
  service.client.verifyIdToken = async () => ({ getPayload: () => ({
    sub: 'sub', email: ' USER@Example.com ', email_verified: true, nonce
  }) });
  assert.equal((await service.exchangeCode('code', authorization)).email, 'user@example.com');
  nonce = 'wrong-nonce';
  await assert.rejects(() => service.exchangeCode('code', authorization), { code: 'AUTHENTICATION_REQUIRED' });
  service.client.verifyIdToken = async () => ({ getPayload: () => ({
    sub: 'sub', email: 'user@example.com', email_verified: false
  }) });
  await assert.rejects(() => service.verifyIdToken('id-token'), { code: 'AUTHENTICATION_REQUIRED' });
});

test('Google: OAuth state expires, binds to browser and is consumed once', async () => {
  const entries = new Map();
  const repo = new TokenRepository({
    async set(key, value, mode, ttlSeconds) {
      assert.equal(mode, 'EX');
      entries.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
    },
    async eval(_script, _numKeys, key, browserHash) {
      const entry = entries.get(key);
      if (!entry || entry.expiresAt <= Date.now()) {
        entries.delete(key);
        return null;
      }
      if (JSON.parse(entry.value).browserHash !== browserHash) return null;
      entries.delete(key);
      return entry.value;
    }
  });
  await repo.saveGoogleOAuthState('state', { browserHash: 'browser' });
  assert.equal(await repo.consumeGoogleOAuthState('state', 'other-browser'), null);
  const results = await Promise.all([
    repo.consumeGoogleOAuthState('state', 'browser'), repo.consumeGoogleOAuthState('state', 'browser')
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  await repo.saveGoogleOAuthState('expired', { browserHash: 'browser' }, -1);
  assert.equal(await repo.consumeGoogleOAuthState('expired', 'browser'), null);
});

test('Google: Redis outage never falls back to local OAuth state', async () => {
  const repo = new TokenRepository({
    set: async () => { throw new Error('Redis offline'); },
    eval: async () => { throw new Error('Redis offline'); }
  });
  await assert.rejects(() => repo.saveGoogleOAuthState('state', { browserHash: 'browser' }), /Redis offline/);
  await assert.rejects(() => repo.consumeGoogleOAuthState('state', 'browser'), /Redis offline/);
  assert.equal(repo._memoryStore, undefined);
  assert.equal(repo._useMemory, undefined);
});

test('Google: links local account, activates it and keeps existing user ID and password', async () => {
  const users = new FakeUserRepository();
  const local = await users.create({
    email: 'user@example.com', full_name: 'Local User', password_hash: 'existing-hash'
  });
  const profile = { googleId: 'sub', email: 'USER@example.com', fullName: 'Google User', emailVerified: true };
  let issued = 0;
  const service = new AuthService(users, new FakeTokenRepository(), {
    generateTokenPair: async () => { issued++; return { accessToken: 'access', refreshToken: 'refresh' }; }
  }, { verifyIdToken: async () => profile }, new FakeActivityLogRepository());
  const result = await service.googleLogin({ idToken: 'token' });
  assert.equal(result.user.id, local.id);
  assert.equal(result.user.password_hash, 'existing-hash');
  assert.equal(result.user.google_id, 'sub');
  assert.equal(result.user.status, 'ACTIVE');
  assert.ok(result.user.email_verified_at);
  await users.update(local.id, { status: 'SUSPENDED' });
  await assert.rejects(() => service.googleLogin({ idToken: 'token' }), { statusCode: 403 });
  assert.equal(issued, 1);
});

test('Google: rejects unverified email, conflicting Google ID and locked local user before mutation', async () => {
  const users = new FakeUserRepository();
  const local = await users.create({
    email: 'user@example.com', full_name: 'User', status: 'SUSPENDED'
  });
  const profile = { googleId: 'sub', email: local.email, fullName: 'User', emailVerified: true };
  const service = new AuthService(users, new FakeTokenRepository(), {
    generateTokenPair: async () => assert.fail('Must not issue tokens')
  }, { verifyIdToken: async () => profile }, new FakeActivityLogRepository());
  await assert.rejects(() => service.googleLogin({ idToken: 'token' }), { statusCode: 403 });
  assert.equal((await users.findById(local.id)).google_id, undefined);
  await users.update(local.id, { status: 'ACTIVE', google_id: 'other-sub' });
  await assert.rejects(() => service.googleLogin({ idToken: 'token' }), { statusCode: 409 });
  profile.emailVerified = false;
  await assert.rejects(() => service.googleLogin({ idToken: 'token' }), { statusCode: 401 });
});
