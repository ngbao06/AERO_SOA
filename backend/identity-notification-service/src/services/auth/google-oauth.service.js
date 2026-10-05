import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/error.middleware.js';

/**
 * GoogleOAuthService
 * Xác thực Google OAuth2 credentials thật qua google-auth-library.
 * Hỗ trợ 2 flow:
 *   1. idToken → verifyIdToken() xác minh chữ ký Google
 *   2. authorizationCode → getToken() đổi code lấy tokens, rồi verify id_token
 */
export class GoogleOAuthService {
  constructor() {
    const clientId = env.GOOGLE.CLIENT_ID;
    const clientSecret = env.GOOGLE.CLIENT_SECRET;
    const redirectUri = env.GOOGLE.REDIRECT_URI;

    if (!clientId) {
      // ponytail: defer crash to call-time, don't block startup for services not using Google
      this._disabled = true;
      return;
    }

    this._disabled = false;
    this.client = new OAuth2Client(clientId, clientSecret, redirectUri);
    this.clientId = clientId;
  }

  /**
   * Verify Google ID Token và trả về profile chuẩn
   * @param {string} idToken - JWT ID Token từ Google Sign-In
   * @returns {Promise<{googleId: string, email: string, fullName: string, emailVerified: boolean}>}
   */
  async verifyIdToken(idToken) {
    this._ensureEnabled();
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.clientId
      });
      const payload = ticket.getPayload();
      return this._extractProfile(payload);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        `Google ID token verification failed: ${err.message}`,
        401,
        'GOOGLE_AUTH_FAILED'
      );
    }
  }

  /**
   * Đổi Authorization Code lấy tokens, rồi verify id_token
   * @param {string} code - Authorization Code từ Google OAuth consent
   * @returns {Promise<{googleId: string, email: string, fullName: string, emailVerified: boolean}>}
   */
  async exchangeCode(code) {
    this._ensureEnabled();
    try {
      const { tokens } = await this.client.getToken(code);
      if (!tokens.id_token) {
        throw new Error('No id_token returned from Google');
      }
      return await this.verifyIdToken(tokens.id_token);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        `Google authorization code exchange failed: ${err.message}`,
        401,
        'GOOGLE_AUTH_FAILED'
      );
    }
  }

  _extractProfile(payload) {
    if (!payload?.sub || !payload?.email) {
      throw new AppError('Google token payload missing required fields', 401, 'GOOGLE_AUTH_FAILED');
    }
    return {
      googleId: payload.sub,
      email: payload.email,
      fullName: payload.name || payload.email.split('@')[0],
      emailVerified: payload.email_verified ?? false
    };
  }

  _ensureEnabled() {
    if (this._disabled) {
      throw new AppError(
        'Google OAuth is not configured. Set GOOGLE_CLIENT_ID in environment.',
        501,
        'GOOGLE_AUTH_NOT_CONFIGURED'
      );
    }
  }
}

export const googleOAuthService = new GoogleOAuthService();
export default googleOAuthService;
