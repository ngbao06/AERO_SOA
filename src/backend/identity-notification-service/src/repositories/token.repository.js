import { redisClient } from '../config/redis.js';

/** Redis token access. Redis failures are propagated so auth fails closed. */
export class TokenRepository {
  constructor(client = redisClient) {
    this.client = client;
  }

  async saveGoogleOAuthState(state, data, ttlSeconds = 600) {
    await this.client.set(`token:oauth:google:${state}`, JSON.stringify(data), 'EX', ttlSeconds);
  }

  async consumeGoogleOAuthState(state, browserHash) {
    const key = `token:oauth:google:${state}`;
    const value = await this.client.eval(`
      local value = redis.call('GET', KEYS[1])
      if not value then return nil end
      if cjson.decode(value).browserHash ~= ARGV[1] then return nil end
      redis.call('DEL', KEYS[1])
      return value
    `, 1, key, browserHash);
    return value ? JSON.parse(value) : null;
  }

  async saveRefreshToken(userId, tokenId, tokenHash, tokenMetadata = {}, ttlSeconds = 604800) {
    const payload = JSON.stringify({
      schemaVersion: 1,
      userId,
      tokenId,
      tokenHash,
      createdAt: new Date().toISOString(),
      ...tokenMetadata
    });
    await this.client.set(`token:refresh:${userId}:${tokenId}`, payload, 'EX', ttlSeconds);
    return true;
  }

  async getRefreshToken(userId, tokenId) {
    const data = await this.client.get(`token:refresh:${userId}:${tokenId}`);
    return data ? JSON.parse(data) : null;
  }

  async revokeRefreshToken(userId, tokenId) {
    await this.client.del(`token:refresh:${userId}:${tokenId}`);
    return true;
  }

  async revokeAllUserTokens(userId) {
    const stream = this.client.scanStream({ match: `token:refresh:${userId}:*`, count: 100 });
    const keys = [];
    for await (const batch of stream) keys.push(...batch);
    if (keys.length > 0) await this.client.del(...keys);
    return true;
  }

  async blacklistAccessToken(jti, ttlSeconds = 900) {
    if (!jti) return false;
    await this.client.set(`token:blacklist:${jti}`, '1', 'EX', ttlSeconds);
    return true;
  }

  async isTokenBlacklisted(jti) {
    if (!jti) return false;
    return (await this.client.get(`token:blacklist:${jti}`)) === '1';
  }

  async saveEmailVerificationToken(token, data, ttlSeconds = 86400) {
    await this.client.set(`token:verify_email:${token}`, JSON.stringify(data), 'EX', ttlSeconds);
    return true;
  }

  async getOrCreateEmailVerificationToken(eventId, proposedToken, data, ttlSeconds = 86400) {
    const eventKey = `token:verify_email:event:${eventId}`;
    const tokenKey = `token:verify_email:${proposedToken}`;
    return this.client.eval(`
      local existing = redis.call('GET', KEYS[1])
      if existing then return existing end
      redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[1])
      redis.call('SET', KEYS[1], ARGV[3], 'EX', ARGV[1])
      return ARGV[3]
    `, 2, eventKey, tokenKey, String(ttlSeconds), JSON.stringify({ ...data, eventId }), proposedToken);
  }

  async getEmailVerificationToken(token) {
    const data = await this.client.get(`token:verify_email:${token}`);
    return data ? JSON.parse(data) : null;
  }

  async deleteEmailVerificationToken(token) {
    const tokenKey = `token:verify_email:${token}`;
    await this.client.eval(`
      local value = redis.call('GET', KEYS[1])
      if value then
        local decoded = cjson.decode(value)
        if decoded.eventId then redis.call('DEL', 'token:verify_email:event:' .. decoded.eventId) end
      end
      redis.call('DEL', KEYS[1])
      return 1
    `, 1, tokenKey);
    return true;
  }

  async deleteEmailVerificationTokensForUser(userId) {
    const stream = this.client.scanStream({ match: 'token:verify_email:*', count: 100 });
    const keys = [];
    const eventKeys = [];
    for await (const batch of stream) {
      const tokenKeys = batch.filter((key) => !key.startsWith('token:verify_email:event:'));
      if (tokenKeys.length === 0) continue;
      const values = await this.client.mget(...tokenKeys);
      values.forEach((value, index) => {
        if (!value) return;
        try {
          const decoded = JSON.parse(value);
          if (decoded.userId === userId) {
            keys.push(tokenKeys[index]);
            if (decoded.eventId) eventKeys.push(`token:verify_email:event:${decoded.eventId}`);
          }
        } catch {
          // Ignore unrelated malformed entries; verification will fail closed on read.
        }
      });
    }
    if (keys.length || eventKeys.length) await this.client.del(...keys, ...eventKeys);
    return true;
  }
}

export const tokenRepository = new TokenRepository();
export default tokenRepository;
