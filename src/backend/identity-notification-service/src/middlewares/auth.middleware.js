import { verifyAccessToken } from '../config/jwt.js';
import { env } from '../config/env.js';
import { tokenService } from '../services/auth/token.service.js';
import { ApiResponse } from '../dto/response/api.response.js';
import { getAccessToken, requiresCsrf, validateCsrf } from '../security/auth-session.js';

/**
 * Middleware xác thực Access Token (JWT Bearer)
 * Tuân thủ Section 1.3, 2.3 và 12.1 trong shared/docs/APIs.md
 */
export const authenticate = async (req, res, next) => {
  const { token, transport } = getAccessToken(req);

  if (!token) {
    return ApiResponse.error(res, {
      statusCode: 401,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Missing or invalid Authorization header'
    });
  }

  if (transport === 'cookie' && requiresCsrf(req) && !validateCsrf(req)) {
    return ApiResponse.error(res, {
      statusCode: 403,
      code: 'CSRF_VALIDATION_FAILED',
      message: 'Missing or invalid CSRF token'
    });
  }

  try {
    // 1. Xác minh chữ ký và thời hạn JWT
    const decoded = verifyAccessToken(token);

    if (!decoded.sub) {
      return ApiResponse.error(res, {
        statusCode: 401,
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Missing sub claim in token'
      });
    }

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
        // Bug 8: Trả về 503 nếu Redis sập thay vì fail-open cho route protected
        console.error('[AuthMiddleware] Redis check failed:', redisErr.message);
        return ApiResponse.error(res, {
          statusCode: 503,
          code: 'SERVICE_UNAVAILABLE',
          message: 'Authentication service temporarily unavailable'
        });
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
    req.authTransport = transport;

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
  const { token } = getAccessToken(req);

  if (!token) {
    return next();
  }

  try {
    const decoded = verifyAccessToken(token);

    if (!decoded.sub) return next();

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
