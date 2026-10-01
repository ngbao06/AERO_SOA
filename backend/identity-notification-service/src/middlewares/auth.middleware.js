import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { tokenService } from '../services/auth/token.service.js';
import { ApiResponse } from '../dto/response/api.response.js';

/**
 * Middleware xác thực Access Token (JWT Bearer)
 * Tuân thủ Section 1.3, 2.3 và 12.1 trong shared/docs/APIs.md
 */
export const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return ApiResponse.error(res, {
      statusCode: 401,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Missing or invalid Authorization header'
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    // 1. Xác minh chữ ký và thời hạn JWT
    const decoded = jwt.verify(token, env.JWT.ACCESS_SECRET);

    // 2. Kiểm tra Redis Blacklist nếu token có jti (Token Revocation / Logout)
    if (decoded.jti) {
      try {
        const isBlacklisted = await tokenService.isAccessTokenBlacklisted(decoded.jti);
        if (isBlacklisted) {
          return ApiResponse.error(res, {
            statusCode: 401,
            code: 'TOKEN_REVOKED',
            message: 'Access token has been revoked'
          });
        }
      } catch (redisErr) {
        // Trong trường hợp Redis tạm ngắt kết nối, log cảnh báo nhưng không làm gián đoạn nếu token vẫn hợp lệ
        console.warn('[AuthMiddleware] Redis check failed:', redisErr.message);
      }
    }

    // 3. Chuẩn hóa claims người dùng
    const userRole = decoded.role || (Array.isArray(decoded.roles) ? decoded.roles[0] : 'PASSENGER');
    const userRoles = Array.isArray(decoded.roles) ? decoded.roles : [userRole];

    req.user = {
      userId: decoded.userId || decoded.sub || decoded.id,
      email: decoded.email,
      role: userRole,
      roles: userRoles,
      jti: decoded.jti
    };

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return ApiResponse.error(res, {
        statusCode: 401,
        code: 'TOKEN_EXPIRED',
        message: 'Access token has expired'
      });
    }

    return ApiResponse.error(res, {
      statusCode: 401,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Invalid access token'
    });
  }
};

/**
 * Middleware xác thực tùy chọn (Optional Authentication)
 * Không chặn request nếu không có token, nhưng nếu có token hợp lệ thì parse ra req.user
 */
export const optionalAuthenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, env.JWT.ACCESS_SECRET);

    if (decoded.jti) {
      try {
        const isBlacklisted = await tokenService.isAccessTokenBlacklisted(decoded.jti);
        if (isBlacklisted) return next();
      } catch {
        // bỏ qua lỗi redis ở optional
      }
    }

    const userRole = decoded.role || (Array.isArray(decoded.roles) ? decoded.roles[0] : 'PASSENGER');
    req.user = {
      userId: decoded.userId || decoded.sub || decoded.id,
      email: decoded.email,
      role: userRole,
      roles: Array.isArray(decoded.roles) ? decoded.roles : [userRole],
      jti: decoded.jti
    };
  } catch {
    // Không ném lỗi đối với optional
  }

  next();
};

export default { authenticate, optionalAuthenticate };
