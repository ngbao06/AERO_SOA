import crypto from 'crypto';
import {
  JWT_CONFIG,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  decodeToken
} from '../../config/jwt.js';
import { tokenRepository } from '../../repositories/token.repository.js';
import { AppError } from '../../middlewares/error.middleware.js';

/**
 * TokenService
 * Quản lý vòng đời cấp phát, xác minh, xoay vòng (rotation) và thu hồi JWT tokens
 * Tuân thủ Section 5 trong AI_RULES.md và Redis Contract tại Database_Design.md
 */
export class TokenService {
  constructor(repo = tokenRepository) {
    this.tokenRepository = repo;
  }

  /**
   * Cấp cặp Access Token (15m) & Refresh Token (7d)
   */
  async generateTokenPair(user, metadata = {}) {
    const userId = user.id || user.userId;
    const jti = crypto.randomUUID();
    const tokenId = crypto.randomUUID();

    const role = user.role || 'PASSENGER';
    const roles = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [role];

    // 1. Ký Access Token (15 phút)
    const accessToken = signAccessToken({
      userId,
      email: user.email,
      role,
      roles,
      jti
    });

    // 2. Ký Refresh Token (7 ngày)
    const refreshToken = signRefreshToken({
      userId,
      tokenId
    });

    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

    // 3. Lưu Refresh Token metadata vào Redis Whitelist
    await this.tokenRepository.saveRefreshToken(
      userId,
      tokenId,
      tokenHash,
      {
        ...metadata,
        jtiPair: jti
      },
      JWT_CONFIG.REFRESH_TTL_SECONDS
    );

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: JWT_CONFIG.ACCESS_TTL_SECONDS,
      refreshExpiresIn: JWT_CONFIG.REFRESH_TTL_SECONDS,
      jti,
      tokenId
    };
  }

  /**
   * Xoay vòng Refresh Token (Token Rotation):
   * Xác minh chữ ký -> Kiểm tra Whitelist -> Thu hồi token cũ -> Cấp cặp token mới
   * @param {string} incomingRefreshToken
   * @param {Object|Function} userResolver - Đối tượng user hoặc hàm resolve user async (userId) => user
   * @param {Object} [metadata={}]
   * @returns {Promise<Object>}
   */
  async rotateRefreshToken(incomingRefreshToken, userResolver, metadata = {}) {
    let decoded;
    try {
      decoded = verifyRefreshToken(incomingRefreshToken);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new AppError('Refresh token has expired. Please login again.', 401, 'TOKEN_EXPIRED');
      }
      throw new AppError('Invalid refresh token signature', 401, 'TOKEN_REVOKED');
    }

    const { userId, tokenId } = decoded;

    if (!userId || !tokenId) {
      throw new AppError('Malformed refresh token claims', 401, 'TOKEN_REVOKED');
    }

    // 1. Kiểm tra trong Redis Whitelist
    const stored = await this.tokenRepository.getRefreshToken(userId, tokenId);
    if (!stored) {
      // Phát hiện tái sử dụng token đã thu hồi -> Thu hồi toàn bộ phiên
      await this.tokenRepository.revokeAllUserTokens(userId);
      throw new AppError(
        'Refresh token has been revoked or already used. Please login again.',
        401,
        'TOKEN_REVOKED'
      );
    }

    const incomingHash = crypto.createHash('sha256').update(incomingRefreshToken).digest('hex');
    const storedHash = typeof stored.tokenHash === 'string' ? stored.tokenHash : '';
    const hashesMatch =
      /^[a-f0-9]{64}$/.test(storedHash) &&
      crypto.timingSafeEqual(Buffer.from(incomingHash, 'hex'), Buffer.from(storedHash, 'hex'));

    if (!hashesMatch) {
      await this.tokenRepository.revokeAllUserTokens(userId);
      throw new AppError(
        'Refresh token has been revoked or does not match the stored session.',
        401,
        'TOKEN_REVOKED'
      );
    }

    // 2. Thu hồi token cũ (Một lần dùng duy nhất)
    await this.tokenRepository.revokeRefreshToken(userId, tokenId);

    // 3. Resolve user details
    const user = typeof userResolver === 'function' ? await userResolver(userId) : userResolver;

    // 4. Cấp cặp token mới
    return await this.generateTokenPair(user, metadata);
  }

  /**
   * Thu hồi token khi Đăng xuất (Logout)
   */
  async revokeTokens({ accessToken, jti, refreshToken, userId }) {
    let targetJti = jti;

    if (!targetJti && accessToken) {
      const decoded = decodeToken(accessToken);
      if (decoded?.jti) {
        targetJti = decoded.jti;
      }
    }

    if (targetJti) {
      await this.tokenRepository.blacklistAccessToken(targetJti, JWT_CONFIG.ACCESS_TTL_SECONDS);
    }

    if (userId) {
      await this.tokenRepository.revokeAllUserTokens(userId);
    } else if (refreshToken) {
      try {
        const decodedRefresh = decodeToken(refreshToken);
        if (decodedRefresh?.userId && decodedRefresh?.tokenId) {
          await this.tokenRepository.revokeRefreshToken(decodedRefresh.userId, decodedRefresh.tokenId);
        }
      } catch {
        // ignore decode errors
      }
    }

    return true;
  }

  /**
   * Kiểm tra Access Token có bị đưa vào Blacklist hay không
   */
  async isAccessTokenBlacklisted(jti) {
    if (!jti) return false;
    return await this.tokenRepository.isTokenBlacklisted(jti);
  }
}

export const tokenService = new TokenService();
export default tokenService;
