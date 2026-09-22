import { redisClient } from '../config/redis.js';

/**
 * TokenRepository
 * Tầng Data Access tương tác với Redis cho Refresh Tokens, JWT Blacklist và Email Verification Tokens.
 * Tuân thủ Redis Contract tại Section 6 trong Database_Design.md:
 * - `token:refresh:{user_id}:{token_id}` -> TTL 604800s (7 ngày)
 * - `token:blacklist:{jti}` -> TTL 900s (15 phút)
 */
export class TokenRepository {
  constructor(client = redisClient) {
    this.client = client;
    this._memoryStore = new Map();
    this._useMemory = false;
  }

  setUseMemory(useMemory = true) {
    this._useMemory = useMemory;
  }

  clearMemory() {
    this._memoryStore.clear();
  }

  /**
   * Helper thực thi thao tác Redis với fallback in-memory duy nhất, loại bỏ trùng lặp code
   */
  async _exec(redisOp, memoryOp) {
    if (this._useMemory) return memoryOp();
    try {
      return await redisOp();
    } catch {
      this._useMemory = true;
      return memoryOp();
    }
  }

  /**
   * Lưu Refresh Token vào Redis whitelist
   */
  async saveRefreshToken(userId, tokenId, tokenMetadata = {}, ttlSeconds = 604800) {
    const key = `token:refresh:${userId}:${tokenId}`;
    const payload = JSON.stringify({
      userId,
      tokenId,
      createdAt: new Date().toISOString(),
      ...tokenMetadata
    });

    return this._exec(
      async () => {
        await this.client.set(key, payload, 'EX', ttlSeconds);
        return true;
      },
      () => {
        this._memoryStore.set(key, { value: payload, expiresAt: Date.now() + ttlSeconds * 1000 });
        return true;
      }
    );
  }

  /**
   * Lấy thông tin Refresh Token từ Redis
   */
  async getRefreshToken(userId, tokenId) {
    const key = `token:refresh:${userId}:${tokenId}`;

    return this._exec(
      async () => {
        const data = await this.client.get(key);
        return data ? JSON.parse(data) : null;
      },
      () => {
        const entry = this._memoryStore.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expiresAt) {
          this._memoryStore.delete(key);
          return null;
        }
        return JSON.parse(entry.value);
      }
    );
  }

  /**
   * Xóa/Thu hồi Refresh Token (được gọi khi Token Rotation hoặc Logout)
   */
  async revokeRefreshToken(userId, tokenId) {
    const key = `token:refresh:${userId}:${tokenId}`;

    return this._exec(
      async () => {
        await this.client.del(key);
        this._memoryStore.delete(key);
        return true;
      },
      () => {
        return this._memoryStore.delete(key);
      }
    );
  }

  /**
   * Thu hồi toàn bộ Refresh Token của một người dùng
   */
  async revokeAllUserTokens(userId) {
    const prefix = `token:refresh:${userId}:`;

    return this._exec(
      async () => {
        const keys = await this.client.keys(`${prefix}*`);
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
        for (const k of this._memoryStore.keys()) {
          if (k.startsWith(prefix)) this._memoryStore.delete(k);
        }
        return true;
      },
      () => {
        for (const k of this._memoryStore.keys()) {
          if (k.startsWith(prefix)) this._memoryStore.delete(k);
        }
        return true;
      }
    );
  }

  /**
   * Đưa JTI của Access Token vào Redis Blacklist
   */
  async blacklistAccessToken(jti, ttlSeconds = 900) {
    if (!jti) return;
    const key = `token:blacklist:${jti}`;

    return this._exec(
      async () => {
        await this.client.set(key, '1', 'EX', ttlSeconds);
        return true;
      },
      () => {
        this._memoryStore.set(key, { value: '1', expiresAt: Date.now() + ttlSeconds * 1000 });
        return true;
      }
    );
  }

  /**
   * Kiểm tra xem Access Token (JTI) có nằm trong Blacklist hay không
   */
  async isTokenBlacklisted(jti) {
    if (!jti) return false;
    const key = `token:blacklist:${jti}`;

    return this._exec(
      async () => {
        const result = await this.client.get(key);
        return result === '1';
      },
      () => {
        const entry = this._memoryStore.get(key);
        if (!entry) return false;
        if (Date.now() > entry.expiresAt) {
          this._memoryStore.delete(key);
          return false;
        }
        return true;
      }
    );
  }

  /**
   * Lưu mã kích hoạt / OTP email
   */
  async saveEmailVerificationToken(token, data, ttlSeconds = 86400) {
    const key = `token:verify_email:${token}`;
    const payload = JSON.stringify(data);

    return this._exec(
      async () => {
        await this.client.set(key, payload, 'EX', ttlSeconds);
        return true;
      },
      () => {
        this._memoryStore.set(key, { value: payload, expiresAt: Date.now() + ttlSeconds * 1000 });
        return true;
      }
    );
  }

  /**
   * Lấy dữ liệu kích hoạt email theo token
   */
  async getEmailVerificationToken(token) {
    const key = `token:verify_email:${token}`;

    return this._exec(
      async () => {
        const data = await this.client.get(key);
        return data ? JSON.parse(data) : null;
      },
      () => {
        const entry = this._memoryStore.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expiresAt) {
          this._memoryStore.delete(key);
          return null;
        }
        return JSON.parse(entry.value);
      }
    );
  }

  /**
   * Xóa token kích hoạt email sau khi đã dùng
   */
  async deleteEmailVerificationToken(token) {
    const key = `token:verify_email:${token}`;

    return this._exec(
      async () => {
        await this.client.del(key);
        this._memoryStore.delete(key);
        return true;
      },
      () => {
        return this._memoryStore.delete(key);
      }
    );
  }
}

export const tokenRepository = new TokenRepository();
export default tokenRepository;