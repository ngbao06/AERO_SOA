import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { userRepository } from '../../repositories/user.repository.js';
import { tokenRepository } from '../../repositories/token.repository.js';
import { AppError } from '../../middlewares/error.middleware.js';
import { env } from '../../config/env.js';
import { activityLogRepository } from '../../repositories/activityLog.repository.js';
import { emailService } from '../notification/email.service.js';

const ALGORITHM = 'aes-256-gcm';
const MAX_EMAIL_OTP_ATTEMPTS = 5;
const MAX_EMAIL_OTP_REQUESTS = 5;
const EMAIL_OTP_QUOTA_TTL_SECONDS = 900; // 15 minutes

export function encryptIdentityDocument(text) {
  if (!text) return text;
  const iv = crypto.randomBytes(12);
  const key = Buffer.from(env.ENCRYPTION_KEY, 'utf-8').subarray(0, 32);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptIdentityDocument(encryptedData) {
  if (!encryptedData) return encryptedData;
  try {
    const parts = encryptedData.split(':');
    if (parts.length !== 3 || !parts.every((part) => /^[a-f0-9]+$/i.test(part))) return null;
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encryptedText = Buffer.from(parts[2], 'hex');
    const key = Buffer.from(env.ENCRYPTION_KEY, 'utf-8').subarray(0, 32);
    
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err) {
    console.error('Failed to decrypt identity document:', err.message);
    return null;
  }
}

const VALID_TRANSITIONS = {
  PENDING_VERIFICATION: ['ACTIVE', 'SUSPENDED', 'INACTIVE'],
  ACTIVE: ['SUSPENDED', 'INACTIVE'],
  SUSPENDED: ['ACTIVE', 'INACTIVE'],
  INACTIVE: ['ACTIVE', 'SUSPENDED']
};

/**
 * UserService
 * Xử lý toàn bộ logic nghiệp vụ cho User Profile và Quản trị Admin
 * Tuân thủ Section 3.5 và 3.6 trong APIs.md
 */
export class UserService {
  constructor(
    userRepo = userRepository,
    tokenRepo = tokenRepository,
    activityRepo = activityLogRepository,
    email = emailService
  ) {
    this.userRepository = userRepo;
    this.tokenRepository = tokenRepo;
    this.activityLogRepository = activityRepo;
    this.email = email;
  }

  async audit(actor, action, targetId, metadata = {}) {
    await this.activityLogRepository.create({
      actorId: actor?.userId || targetId,
      actorRole: actor?.role || 'PASSENGER',
      action,
      targetEntity: 'USER',
      targetId,
      metadata
    });
  }

  /**
   * Lấy thông tin hồ sơ của chính user
   */
  async getProfile(userId) {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deleted_at) {
      throw new AppError('User profile not found', 404, 'RESOURCE_NOT_FOUND');
    }
    if (user.identity_document_encrypted) {
      user.identity_document_encrypted = decryptIdentityDocument(user.identity_document_encrypted);
    }
    return user;
  }

  /**
   * Cập nhật hồ sơ cá nhân
   * Chỉ cho phép sửa fullName, phone, dateOfBirth, identityDocument
   */
  async updateProfile(userId, updateData, actor) {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deleted_at) {
      throw new AppError('User profile not found', 404, 'RESOURCE_NOT_FOUND');
    }

    const payload = {};
    if (updateData.fullName !== undefined) payload.full_name = updateData.fullName;
    if (updateData.phone !== undefined) payload.phone = updateData.phone;
    if (updateData.dateOfBirth !== undefined) payload.date_of_birth = updateData.dateOfBirth;
    if (updateData.identityDocument !== undefined) {
      payload.identity_document_encrypted = encryptIdentityDocument(updateData.identityDocument);
    }

    const updated = await this.userRepository.update(userId, payload);
    await this.audit(actor, 'PROFILE_UPDATED', userId, {
      changedFields: Object.keys(payload).map((field) =>
        field === 'identity_document_encrypted' ? 'identityDocument' : field
      )
    });
    return updated;
  }

  /**
   * Đổi mật khẩu tài khoản
   */
  async changePassword(userId, { currentPassword, oldPassword, newPassword }, actor) {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deleted_at) {
      throw new AppError('User not found', 404, 'RESOURCE_NOT_FOUND');
    }

    const current = currentPassword || oldPassword;

    if (!user.password_hash) {
      throw new AppError(
        'Account was registered using Google OAuth. Password change is unavailable.',
        400,
        'VALIDATION_ERROR'
      );
    }

    const isMatch = await bcrypt.compare(current, user.password_hash);
    if (!isMatch) {
      throw new AppError('Incorrect current password', 422, 'BUSINESS_RULE_VIOLATION', [
        { field: 'currentPassword', issue: 'Incorrect password' }
      ]);
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await this.userRepository.update(userId, { password_hash: newHash });

    // Thu hồi toàn bộ refresh tokens cũ trong Redis để bảo mật
    await this.tokenRepository.revokeAllUserTokens(userId);
    await this.audit(actor, 'PASSWORD_CHANGED', userId, { sessionsRevoked: true });

    return true;
  }

  /**
   * Yêu cầu đổi địa chỉ email (sinh OTP lưu vào Redis)
   */
  async requestChangeEmail(userId, { newEmail, currentPassword }, actor) {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deleted_at) {
      throw new AppError('User not found', 404, 'RESOURCE_NOT_FOUND');
    }

    if (user.password_hash) {
      const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
      if (!isMatch) {
        throw new AppError('Incorrect password', 422, 'BUSINESS_RULE_VIOLATION');
      }
    }

    const existing = await this.userRepository.findByEmail(newEmail);
    if (existing && existing.id !== userId) {
      throw new AppError('Email already registered', 409, 'RESOURCE_CONFLICT', [
        { field: 'newEmail', issue: 'Email already registered' }
      ]);
    }

    const quotaKey = `email_change_quota:${userId}`;
    const quota = await this.tokenRepository.getEmailVerificationToken(quotaKey);
    const requestCount = (quota?.count || 0) + 1;
    if (requestCount > MAX_EMAIL_OTP_REQUESTS) {
      throw new AppError(
        'Too many email change OTP requests. Please try again later.',
        429,
        'RATE_LIMIT_EXCEEDED',
        [{ field: 'newEmail', issue: 'OTP request limit exceeded' }]
      );
    }

    // Sinh OTP 6 số ngẫu nhiên
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = crypto.createHash('sha256').update(otp).digest('hex');
    const cacheKey = `email_change:${userId}`;

    await this.tokenRepository.saveEmailVerificationToken(
      cacheKey,
      { userId, newEmail, otp, otpHash, attempts: 0 },
      300 // 5 phút
    );

    try {
      await this.email.sendEmailChangeOtp({
        to: newEmail,
        fullName: user.full_name,
        otp,
        expiresInMinutes: 5
      });
    } catch (error) {
      await this.tokenRepository.deleteEmailVerificationToken(cacheKey).catch(() => {});
      throw error;
    }

    await this.tokenRepository.saveEmailVerificationToken(
      quotaKey,
      { userId, count: requestCount, updatedAt: new Date().toISOString() },
      EMAIL_OTP_QUOTA_TTL_SECONDS
    );

    const [namePart, domainPart] = newEmail.split('@');
    const maskedEmail = `${namePart[0]}***@${domainPart}`;

    await this.audit(actor, 'EMAIL_CHANGE_REQUESTED', userId, { expiresInSeconds: 300 });

    return { maskedEmail, expiresIn: 300, otp };
  }

  /**
   * Xác thực OTP hoàn tất thay đổi email
   */
  async verifyEmailChange(userId, { otp, code }, actor) {
    const targetOtp = (otp || code || '').trim();
    const cacheKey = `email_change:${userId}`;
    const stored = await this.tokenRepository.getEmailVerificationToken(cacheKey);

    if (!stored) {
      throw new AppError('Invalid or expired OTP', 422, 'BUSINESS_RULE_VIOLATION', [
        { field: 'otp', issue: 'Invalid or expired OTP' }
      ]);
    }

    if ((stored.attempts || 0) >= MAX_EMAIL_OTP_ATTEMPTS) {
      await this.tokenRepository.deleteEmailVerificationToken(cacheKey).catch(() => {});
      throw new AppError(
        'Too many failed OTP attempts. Please request a new OTP.',
        429,
        'RATE_LIMIT_EXCEEDED',
        [{ field: 'otp', issue: 'Maximum verification attempts exceeded' }]
      );
    }

    const targetOtpHash = crypto.createHash('sha256').update(targetOtp).digest('hex');
    const hashMatches =
      typeof stored.otpHash === 'string' &&
      stored.otpHash.length === targetOtpHash.length &&
      crypto.timingSafeEqual(Buffer.from(targetOtpHash, 'utf8'), Buffer.from(stored.otpHash, 'utf8'));
    const legacyOtpMatches = !stored.otpHash && stored.otp === targetOtp;

    if (!targetOtp || (!hashMatches && !legacyOtpMatches)) {
      const nextAttempts = (stored.attempts || 0) + 1;
      if (nextAttempts >= MAX_EMAIL_OTP_ATTEMPTS) {
        await this.tokenRepository.deleteEmailVerificationToken(cacheKey).catch(() => {});
        throw new AppError(
          'Too many failed OTP attempts. Please request a new OTP.',
          429,
          'RATE_LIMIT_EXCEEDED',
          [{ field: 'otp', issue: 'Maximum verification attempts exceeded' }]
        );
      }

      await this.tokenRepository.saveEmailVerificationToken(
        cacheKey,
        { ...stored, attempts: nextAttempts },
        300
      );
      throw new AppError('Invalid or expired OTP', 422, 'BUSINESS_RULE_VIOLATION', [
        { field: 'otp', issue: 'Invalid or expired OTP' }
      ]);
    }

    const verifiedAt = new Date().toISOString();
    await this.userRepository.update(userId, {
      email: stored.newEmail,
      email_verified_at: verifiedAt
    });

    await this.tokenRepository.deleteEmailVerificationToken(cacheKey);
    await this.tokenRepository.deleteEmailVerificationToken(`email_change_quota:${userId}`).catch(() => {});
    await this.audit(actor, 'EMAIL_CHANGED', userId, { emailVerified: true });

    return {
      email: stored.newEmail,
      emailVerifiedAt: verifiedAt
    };
  }

  /**
   * Admin: Danh sách người dùng có phân trang và bộ lọc
   */
  async getUsers({ page = 1, limit = 20, pageSize, email, role, status, includeDeleted }) {
    const effectiveLimit = Number(pageSize || limit);
    const result = await this.userRepository.findAll({
      page: Number(page),
      limit: effectiveLimit,
      email,
      role,
      status,
      includeDeleted
    });

    return {
      users: result.rows,
      total: result.count,
      page: Number(page),
      limit: effectiveLimit
    };
  }

  /**
   * Admin: Xem chi tiết một người dùng theo UUID
   */
  async getUserById(userId) {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deleted_at) {
      throw new AppError('User not found', 404, 'RESOURCE_NOT_FOUND');
    }
    if (user.identity_document_encrypted) {
      user.identity_document_encrypted = decryptIdentityDocument(user.identity_document_encrypted);
    }
    return user;
  }

  /**
   * Admin: Phân quyền Role cho người dùng
   */
  async updateUserRole(userId, { role }, actor) {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deleted_at) {
      throw new AppError('User not found', 404, 'RESOURCE_NOT_FOUND');
    }

    await this.userRepository.update(userId, { role });
    await this.audit(actor, 'USER_ROLE_CHANGED', userId, {
      previousRole: user.role,
      newRole: role
    });
    return {
      userId,
      role,
      updatedAt: new Date().toISOString()
    };
  }

  /**
   * Admin: Cập nhật trạng thái người dùng
   */
  async updateUserStatus(userId, { status }, actor) {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deleted_at) {
      throw new AppError('User not found', 404, 'RESOURCE_NOT_FOUND');
    }

    if (user.status !== status) {
      const allowedNextStates = VALID_TRANSITIONS[user.status] || [];
      if (!allowedNextStates.includes(status)) {
        throw new AppError(
          `Invalid status transition from ${user.status} to ${status}`,
          400,
          'VALIDATION_ERROR'
        );
      }
    }

    await this.userRepository.update(userId, { status });

    // Nếu khóa tài khoản, thu hồi toàn bộ token của người dùng
    if (status === 'SUSPENDED' || status === 'INACTIVE') {
      await this.tokenRepository.revokeAllUserTokens(userId);
    }

    await this.audit(actor, 'USER_STATUS_CHANGED', userId, {
      previousStatus: user.status,
      newStatus: status
    });

    return {
      userId,
      status,
      updatedAt: new Date().toISOString()
    };
  }

  /**
   * Admin: Soft delete người dùng và thu hồi toàn bộ phiên làm việc
   */
  async deleteUser(userId, actor) {
    const user = await this.userRepository.findById(userId);
    if (!user || user.deleted_at) {
      throw new AppError('User not found', 404, 'RESOURCE_NOT_FOUND');
    }

    await this.userRepository.softDelete(userId);
    await this.tokenRepository.revokeAllUserTokens(userId);
    await this.audit(actor, 'USER_DELETED', userId, { softDelete: true, sessionsRevoked: true });

    return true;
  }
}

export const userService = new UserService();
export default userService;
