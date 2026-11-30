import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { userRepository } from '../../repositories/user.repository.js';
import { tokenRepository } from '../../repositories/token.repository.js';
import { tokenService } from './token.service.js';
import { AppError } from '../../middlewares/error.middleware.js';
import { googleOAuthService as defaultGoogleOAuthService } from './google-oauth.service.js';
import { encryptIdentityDocument } from '../rbac/user.service.js';
import { activityLogRepository } from '../../repositories/activityLog.repository.js';
import { publishUserRegistered } from '../../events/userRegistered.publisher.js';

/**
 * AuthService
 * Tầng Business Logic cốt lõi xử lý các quy tắc nghiệp vụ xác thực
 * Tuân thủ Section 4.1 trong AI_RULES.md và Section 3 trong APIs.md
 */
export class AuthService {
  constructor(
    userRepo = userRepository,
    tokenRepo = tokenRepository,
    tService = tokenService,
    gService = defaultGoogleOAuthService,
    activityRepo = activityLogRepository,
    userRegisteredPublisher = publishUserRegistered
  ) {
    this.userRepository = userRepo;
    this.tokenRepository = tokenRepo;
    this.tokenService = tService;
    this.googleOAuthService = gService;
    this.activityLogRepository = activityRepo;
    this.userRegisteredPublisher = userRegisteredPublisher;
  }

  async auditUserAction(user, action, metadata = {}) {
    await this.activityLogRepository.create({
      actorId: user.id,
      actorRole: user.role || 'PASSENGER',
      action,
      targetEntity: 'USER',
      targetId: user.id,
      metadata
    });
  }

  /**
   * Đăng ký tài khoản hành khách mới
   * POST /api/v1/auth/register
   */
  async register(dto, metadata = {}) {
    const { email, password, fullName, phone, dateOfBirth, identityDocument } = dto;

    const existingUser = await this.userRepository.findByEmail(email);
    if (existingUser) {
      throw new AppError('Email already registered', 409, 'RESOURCE_CONFLICT', [
        { field: 'email', issue: 'Email already registered' }
      ]);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = crypto.randomUUID();

    const newUser = await this.userRepository.create({
      id: userId,
      email,
      password_hash: passwordHash,
      full_name: fullName,
      phone: phone || null,
      date_of_birth: dateOfBirth || null,
      identity_document_encrypted: identityDocument ? encryptIdentityDocument(identityDocument) : null,
      role: 'PASSENGER',
      status: 'PENDING_VERIFICATION'
    });

    let event;
    try {
      event = await this.userRegisteredPublisher(userId, metadata);
    } catch (error) {
      console.error('[AuthService] UserRegistered publish failed:', error.message);
      const cleanupResults = await Promise.allSettled([
        this.userRepository.softDelete(userId),
        this.tokenRepository.revokeAllUserTokens(userId),
        this.tokenRepository.deleteEmailVerificationTokensForUser?.(userId)
      ]);
      const cleanupFailure = cleanupResults.find((result) => result.status === 'rejected');
      if (cleanupFailure) {
        console.error('[AuthService] Registration rollback cleanup failed:', cleanupFailure.reason?.message);
      }
      throw new AppError(
        'Registration is temporarily unavailable. Please try again later.',
        503,
        'SERVICE_UNAVAILABLE'
      );
    }

    await this.auditUserAction(newUser, 'USER_REGISTERED', {
      status: 'PENDING_VERIFICATION',
      registrationMethod: 'PASSWORD'
    });

    return {
      user: newUser,
      eventId: event.eventId
    };
  }

  /**
   * Xác thực kích hoạt email
   * POST /api/v1/auth/verify-email
   */
  async verifyEmail(dto) {
    const { token } = dto;
    const verifyData = await this.tokenRepository.getEmailVerificationToken(token);
    if (!verifyData?.userId) {
      throw new AppError('Invalid or expired email verification token', 422, 'BUSINESS_RULE_VIOLATION');
    }

    let user = await this.userRepository.findById(verifyData.userId);
    if (!user || user.email !== verifyData.email || user.status !== 'PENDING_VERIFICATION') {
      throw new AppError('Invalid or expired email verification token', 422, 'BUSINESS_RULE_VIOLATION');
    }

    const verifiedAt = new Date().toISOString();

    user = await this.userRepository.update(user.id, {
      status: 'ACTIVE',
      email_verified_at: verifiedAt
    });
    await this.tokenRepository.deleteEmailVerificationToken(token);
    await this.auditUserAction(user, 'EMAIL_VERIFIED', { status: 'ACTIVE' });

    return {
      userId: user.id,
      status: 'ACTIVE',
      emailVerifiedAt: verifiedAt
    };
  }

  /**
   * Đăng nhập người dùng qua email & mật khẩu
   * POST /api/v1/auth/login
   */
  async login(dto, metadata = {}) {
    const { email, password } = dto;

    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new AppError('Invalid email or password', 401, 'AUTHENTICATION_REQUIRED');
    }

    if (!user.password_hash) {
      throw new AppError(
        'Account was created using Google login. Please authenticate with Google.',
        401,
        'AUTHENTICATION_REQUIRED'
      );
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      throw new AppError('Invalid email or password', 401, 'AUTHENTICATION_REQUIRED');
    }

    if (user.status === 'PENDING_VERIFICATION') {
      throw new AppError('Email verification is required before login.', 403, 'FORBIDDEN');
    }

    if (user.status === 'SUSPENDED' || user.status === 'INACTIVE') {
      throw new AppError(
        'Account suspended or inactive. Please contact customer support.',
        403,
        'FORBIDDEN'
      );
    }

    const tokens = await this.tokenService.generateTokenPair(user, metadata);

    return {
      user,
      ...tokens
    };
  }

  /**
   * Bắt đầu luồng redirect Google OAuth2 (GET /api/v1/auth/google).
   */
  async startGoogleLogin(customRedirectUri, clientReturnUrl) {
    const { url, state, nonce, codeVerifier, redirectUri } = await this.googleOAuthService.createAuthorizationRequest(customRedirectUri);
    const browserToken = crypto.randomBytes(32).toString('base64url');
    const browserHash = crypto.createHash('sha256').update(browserToken).digest('hex');
    await this.tokenRepository.saveGoogleOAuthState(state, { browserHash, nonce, codeVerifier, redirectUri, clientReturnUrl });
    return { url, browserToken };
  }

  async googleCallback(dto, browserToken, metadata = {}) {
    if (!browserToken) {
      throw new AppError('Missing Google OAuth browser session', 401, 'GOOGLE_AUTH_FAILED');
    }
    const browserHash = crypto.createHash('sha256').update(browserToken).digest('hex');
    const context = await this.tokenRepository.consumeGoogleOAuthState(dto.state, browserHash);
    if (!context) {
      throw new AppError('Invalid, expired or reused Google OAuth state', 401, 'GOOGLE_AUTH_FAILED');
    }
    if (dto.error) {
      throw new AppError('Google authorization was denied or failed', 401, 'GOOGLE_AUTH_FAILED');
    }
    const result = await this.googleLogin({ authorizationCode: dto.code }, metadata, context);
    return {
      ...result,
      clientReturnUrl: context.clientReturnUrl
    };
  }

  /** Đăng nhập / Đăng ký qua credentials đã được Google xác minh. */
  async googleLogin(dto, metadata = {}, oauthContext = {}) {
    const { authorizationCode, idToken } = dto;

    let profile;
    if (idToken) {
      profile = await this.googleOAuthService.verifyIdToken(idToken);
    } else if (authorizationCode) {
      profile = await this.googleOAuthService.exchangeCode(authorizationCode, oauthContext);
    } else {
      throw new AppError(
        'Either idToken or authorizationCode is required',
        400,
        'VALIDATION_ERROR'
      );
    }

    if (profile.emailVerified !== true) {
      throw new AppError('Google email is not verified', 401, 'AUTHENTICATION_REQUIRED');
    }
    const { googleId, fullName } = profile;
    const email = profile.email.trim().toLowerCase();

    let user = await this.userRepository.findByGoogleId(googleId);
    if (!user) {
      user = await this.userRepository.findByEmail(email);
    }

    if (user) {
      if (user.status === 'SUSPENDED' || user.status === 'INACTIVE') {
        throw new AppError('Account suspended or inactive', 403, 'FORBIDDEN');
      }
      if (user.google_id && user.google_id !== googleId) {
        throw new AppError('Account is linked to a different Google identity', 409, 'RESOURCE_CONFLICT');
      }
      if (!user.google_id || !user.email_verified_at || user.status === 'PENDING_VERIFICATION') {
        user = await this.userRepository.update(user.id, {
          google_id: googleId,
          email_verified_at: user.email_verified_at || new Date().toISOString(),
          status: 'ACTIVE'
        });
      }
    } else {
      const newUserId = crypto.randomUUID();
      user = await this.userRepository.create({
        id: newUserId,
        email,
        full_name: fullName,
        google_id: googleId,
        role: 'PASSENGER',
        status: 'ACTIVE',
        email_verified_at: new Date().toISOString()
      });
      try {
        await this.userRegisteredPublisher(user.id, metadata);
      } catch (error) {
        console.error('[AuthService] Google UserRegistered publish failed:', error.message);
        await Promise.allSettled([
          this.userRepository.softDelete(user.id),
          this.tokenRepository.revokeAllUserTokens(user.id)
        ]);
        throw new AppError(
          'Registration is temporarily unavailable. Please try again later.',
          503,
          'SERVICE_UNAVAILABLE'
        );
      }
      await this.auditUserAction(user, 'USER_REGISTERED', {
        status: 'ACTIVE',
        registrationMethod: 'GOOGLE'
      });
    }

    if (user.status === 'SUSPENDED' || user.status === 'INACTIVE') {
      throw new AppError('Account suspended or inactive', 403, 'FORBIDDEN');
    }

    const tokens = await this.tokenService.generateTokenPair(user, metadata);

    return {
      user,
      ...tokens
    };
  }

  /**
   * Làm mới Token (Token Rotation)
   * POST /api/v1/auth/refresh và /api/v1/auth/refresh-token
   */
  async refreshToken(refreshToken, metadata = {}) {
    if (!refreshToken) {
      throw new AppError('Refresh token is required', 400, 'VALIDATION_ERROR');
    }

    return await this.tokenService.rotateRefreshToken(
      refreshToken,
      async (userId) => {
        const user = await this.userRepository.findById(userId);
        if (!user || user.deleted_at) {
          throw new AppError('User associated with token no longer exists', 401, 'AUTHENTICATION_REQUIRED');
        }
        if (user.status !== 'ACTIVE') {
          throw new AppError('Account suspended or inactive', 403, 'FORBIDDEN');
        }
        return user;
      },
      metadata
    );
  }

  /**
   * Đăng xuất và thu hồi Access/Refresh Token
   * POST /api/v1/auth/logout
   */
  async logout(user, refreshToken = null) {
    await this.tokenService.revokeTokens({
      jti: user?.jti,
      userId: user?.userId,
      refreshToken
    });
    return true;
  }

  /**
   * Xác minh Access Token cho Nginx API Gateway auth_request sub-request
   * GET /api/v1/auth/verify
   */
  async verifyToken(user) {
    if (!user || !user.userId) {
      throw new AppError('Missing user identity claims', 401, 'AUTHENTICATION_REQUIRED');
    }

    if (user.jti) {
      const isBlacklisted = await this.tokenService.isAccessTokenBlacklisted(user.jti);
      if (isBlacklisted) {
        throw new AppError('Access token has been revoked', 401, 'TOKEN_REVOKED');
      }
    }

    const dbUser = await this.userRepository.findById(user.userId);
    if (!dbUser || dbUser.deleted_at) {
      throw new AppError('User account no longer exists', 401, 'AUTHENTICATION_REQUIRED');
    }
    if (dbUser.status !== 'ACTIVE') {
      throw new AppError('User account is not active', 403, 'FORBIDDEN');
    }
    return {
      userId: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      roles: [dbUser.role],
      jti: user.jti || null
    };
  }
}

export const authService = new AuthService();
export default authService;
