import './helpers/test-env.js';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { test } from 'node:test';
import bcrypt from 'bcryptjs';
import { TokenService } from '../src/services/auth/token.service.js';
import { AuthService } from '../src/services/auth/auth.service.js';
import { UserRepository } from '../src/repositories/user.repository.js';
import { TokenRepository } from '../src/repositories/token.repository.js';
import { NotificationLogRepository } from '../src/repositories/notificationLog.repository.js';
import { decryptIdentityDocument } from '../src/services/rbac/user.service.js';
import { createCorsOriginValidator } from '../src/config/cors.js';
import { parseCorsOrigins } from '../src/config/env.js';
import { JWT_CONFIG, signRefreshToken } from '../src/config/jwt.js';
import { FakeTokenRepository, FakeUserRepository } from './helpers/fake.repositories.js';

test('refresh token is stored as SHA-256 hash and rotates once', async () => {
  const repo = new FakeTokenRepository();
  const service = new TokenService(repo);
  const user = { id: crypto.randomUUID(), email: 'active@example.com', role: 'PASSENGER', status: 'ACTIVE' };
  const first = await service.generateTokenPair(user);
  const stored = await repo.getRefreshToken(user.id, first.tokenId);
  assert.equal(stored.schemaVersion, 1);
  assert.equal(stored.tokenHash, crypto.createHash('sha256').update(first.refreshToken).digest('hex'));
  assert.equal(JSON.stringify(stored).includes(first.refreshToken), false);

  const rotated = await service.rotateRefreshToken(first.refreshToken, user);
  assert.notEqual(rotated.refreshToken, first.refreshToken);
  await assert.rejects(() => service.rotateRefreshToken(first.refreshToken, user), {
    statusCode: 401,
    code: 'TOKEN_REVOKED'
  });
});

test('fake refresh tokens and stored-hash mismatches fail closed', async () => {
  const repo = new FakeTokenRepository();
  const service = new TokenService(repo);
  const user = { id: crypto.randomUUID(), email: 'active@example.com', role: 'PASSENGER', status: 'ACTIVE' };
  await assert.rejects(() => service.rotateRefreshToken('mock-audit-token', user), {
    statusCode: 401,
    code: 'TOKEN_REVOKED'
  });

  const pair = await service.generateTokenPair(user);
  const stored = await repo.getRefreshToken(user.id, pair.tokenId);
  stored.tokenHash = '0'.repeat(64);
  repo._set(`refresh:${user.id}:${pair.tokenId}`, stored, 604800);
  await assert.rejects(() => service.rotateRefreshToken(pair.refreshToken, user), {
    statusCode: 401,
    code: 'TOKEN_REVOKED'
  });
});

test('expired refresh tokens and tokens with missing claims are rejected', async () => {
  const repo = new FakeTokenRepository();
  const service = new TokenService(repo);
  const userId = crypto.randomUUID();
  const malformed = signRefreshToken({ userId, tokenId: undefined });
  await assert.rejects(() => service.rotateRefreshToken(malformed, {}), {
    statusCode: 401,
    code: 'TOKEN_REVOKED'
  });

  const originalExpiry = JWT_CONFIG.REFRESH_EXPIRES_IN;
  try {
    JWT_CONFIG.REFRESH_EXPIRES_IN = -1;
    const expired = signRefreshToken({ userId, tokenId: crypto.randomUUID() });
    await assert.rejects(() => service.rotateRefreshToken(expired, {}), {
      statusCode: 401,
      code: 'TOKEN_EXPIRED'
    });
  } finally {
    JWT_CONFIG.REFRESH_EXPIRES_IN = originalExpiry;
  }
});

test('pending users cannot login or pass gateway verification', async () => {
  const users = new FakeUserRepository();
  const tokens = new FakeTokenRepository();
  const password = 'StrongPassword!123';
  const user = await users.create({
    email: 'pending@example.com',
    password_hash: await bcrypt.hash(password, 12),
    full_name: 'Pending User',
    status: 'PENDING_VERIFICATION'
  });
  const service = new AuthService(users, tokens, new TokenService(tokens), {});
  await assert.rejects(() => service.login({ email: user.email, password }), {
    statusCode: 403,
    code: 'FORBIDDEN'
  });
  await assert.rejects(() => service.verifyToken({ userId: user.id }), {
    statusCode: 403,
    code: 'FORBIDDEN'
  });
  await assert.rejects(() => service.verifyToken({ userId: crypto.randomUUID() }), {
    statusCode: 401,
    code: 'AUTHENTICATION_REQUIRED'
  });
});

test('email verification cannot fall back to an email address', async () => {
  const users = new FakeUserRepository();
  const tokens = new FakeTokenRepository();
  const user = await users.create({ email: 'pending@example.com', status: 'PENDING_VERIFICATION' });
  const service = new AuthService(users, tokens, new TokenService(tokens), {});
  await assert.rejects(
    () => service.verifyEmail({ token: 'missing', email: user.email }),
    { statusCode: 422, code: 'BUSINESS_RULE_VIOLATION' }
  );
  assert.equal((await users.findById(user.id)).status, 'PENDING_VERIFICATION');
});

test('production repositories propagate infrastructure errors', async () => {
  const databaseError = new Error('PostgreSQL offline');
  const redisError = new Error('Redis offline');
  const mongoError = new Error('MongoDB offline');
  const users = new UserRepository({ findOne: async () => { throw databaseError; } });
  const tokens = new TokenRepository({ get: async () => { throw redisError; } });
  const logs = new NotificationLogRepository({ create: async () => { throw mongoError; } });
  await assert.rejects(() => users.findByEmail('user@example.com'), databaseError);
  await assert.rejects(() => tokens.getRefreshToken('user', 'token'), redisError);
  await assert.rejects(() => logs.create({ userId: 'user', channel: 'EMAIL', template: 'TEST' }), mongoError);
});

test('CORS parsing is strict and malformed encrypted identity data stays hidden', async () => {
  assert.deepEqual(parseCorsOrigins(' http://localhost:5173,https://admin.example.com, '), [
    'http://localhost:5173',
    'https://admin.example.com'
  ]);
  const validator = createCorsOriginValidator(['https://allowed.example.com']);
  await new Promise((resolve, reject) => validator('https://allowed.example.com', (err, allowed) => {
    try { assert.ifError(err); assert.equal(allowed, true); resolve(); } catch (error) { reject(error); }
  }));
  await new Promise((resolve, reject) => validator('https://blocked.example.com', (err) => {
    try { assert.equal(err?.code, 'CORS_ORIGIN_DENIED'); resolve(); } catch (error) { reject(error); }
  }));
  assert.equal(decryptIdentityDocument('plaintext-document'), null);
  assert.equal(decryptIdentityDocument('bad:hex:value'), null);
});
