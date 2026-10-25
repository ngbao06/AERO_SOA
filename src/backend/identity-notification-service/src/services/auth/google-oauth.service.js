import { OAuth2Client } from 'google-auth-library';
import crypto from 'node:crypto';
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
  constructor(config = env.GOOGLE) {
    const clientId = config.CLIENT_ID?.trim();
    const clientSecret = config.CLIENT_SECRET?.trim();
    const redirectUri = config.REDIRECT_URI?.trim();
    this.clientSecret = clientSecret;
    this.redirectUri = redirectUri;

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
  async verifyIdToken(idToken, nonce) {
    this._ensureEnabled();
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.clientId
      });
      const payload = ticket.getPayload();
      if (nonce && payload?.nonce !== nonce) {
        throw new AppError('Invalid Google ID token nonce', 401, 'AUTHENTICATION_REQUIRED');
      }
      return this._extractProfile(payload);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        'Google ID token verification failed',
        401,
        'AUTHENTICATION_REQUIRED'
      );
    }
  }

  /**
   * Đổi Authorization Code lấy tokens, rồi verify id_token
   * @param {string} code - Authorization Code từ Google OAuth consent
   * @returns {Promise<{googleId: string, email: string, fullName: string, emailVerified: boolean}>}
   */
  async exchangeCode(code, { codeVerifier, nonce, redirectUri } = {}) {
    this._ensureCodeFlowConfigured();
    const targetRedirectUri = redirectUri || this.redirectUri;
    try {
      const { tokens } = await this.client.getToken(codeVerifier
        ? { code, codeVerifier, redirect_uri: targetRedirectUri }
        : { code, redirect_uri: targetRedirectUri });
      if (!tokens.id_token) {
        throw new Error('No id_token returned from Google');
      }
      return await this.verifyIdToken(tokens.id_token, nonce);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        'Google authorization code exchange failed',
        401,
        'AUTHENTICATION_REQUIRED'
      );
    }
  }

  async createAuthorizationRequest(customRedirectUri) {
    this._ensureCodeFlowConfigured();
    const state = crypto.randomBytes(32).toString('base64url');
    const nonce = crypto.randomBytes(32).toString('base64url');
    const { codeVerifier, codeChallenge } = await this.client.generateCodeVerifierAsync();
    const redirect_uri = customRedirectUri || this.redirectUri;
    const url = this.client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'],
      state, nonce,
      redirect_uri,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256'
    });
    return { url, state, nonce, codeVerifier, redirectUri: redirect_uri };
  }

  _ensureCodeFlowConfigured() {
    this._ensureEnabled();
    if (!this.clientSecret || !this.redirectUri) {
      throw new AppError(
        'Google authorization code flow is not configured. Set GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI in environment.',
        501, 'GOOGLE_AUTH_NOT_CONFIGURED'
      );
    }
  }

  _extractProfile(payload) {
    if (!payload?.sub || !payload?.email) {
      throw new AppError('Google token payload missing required fields', 401, 'AUTHENTICATION_REQUIRED');
    }
    if (payload.email_verified !== true) {
      throw new AppError('Google email is not verified', 401, 'AUTHENTICATION_REQUIRED');
    }
    return {
      googleId: payload.sub,
      email: payload.email.trim().toLowerCase(),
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
