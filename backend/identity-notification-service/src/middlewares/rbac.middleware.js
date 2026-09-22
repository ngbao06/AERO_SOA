import { ApiResponse } from '../dto/response/api.response.js';
import { authenticate, optionalAuthenticate } from './auth.middleware.js';

export { authenticate, optionalAuthenticate };

/**
 * Middleware phân quyền dựa trên Role (Role-Based Access Control)
 * Tuân thủ Section 1.3 và Section 5 trong AI_RULES.md
 * 
 * @param {...string} allowedRoles - Danh sách các role được phép truy cập (PASSENGER, GATE_AGENT, ADMIN)
 */
export const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return ApiResponse.error(res, {
        statusCode: 401,
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication required before authorization check'
      });
    }

    const hasPermission = allowedRoles.some((role) => {
      if (req.user.roles && Array.isArray(req.user.roles)) {
        return req.user.roles.includes(role);
      }
      return req.user.role === role;
    });

    if (!hasPermission) {
      return ApiResponse.error(res, {
        statusCode: 403,
        code: 'ROLE_REQUIRED',
        message: `Forbidden: Access requires one of the following roles: [${allowedRoles.join(', ')}]`,
        details: [
          {
            field: 'role',
            issue: `User role '${req.user.role}' is not authorized for this resource`
          }
        ]
      });
    }

    next();
  };
};

/**
 * Shortcut yêu cầu quyền ADMIN
 */
export const requireAdmin = authorize('ADMIN');

/**
 * Shortcut yêu cầu quyền GATE_AGENT hoặc ADMIN
 */
export const requireGateAgentOrAdmin = authorize('GATE_AGENT', 'ADMIN');

/**
 * Middleware kiểm tra quyền sở hữu resource hoặc là ADMIN (Owner or Admin pattern)
 * Ví dụ: user chỉ được xem notification của chính mình trừ khi là ADMIN
 * 
 * @param {string|Function} [ownerIdSelector='userId'] - Tên param trong req.params hoặc hàm trích xuất userId
 */
export const requireOwnerOrAdmin = (ownerIdSelector = 'userId') => {
  return (req, res, next) => {
    if (!req.user) {
      return ApiResponse.error(res, {
        statusCode: 401,
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication required'
      });
    }

    // Nếu là ADMIN, luôn cho phép truy cập
    if (req.user.role === 'ADMIN' || (Array.isArray(req.user.roles) && req.user.roles.includes('ADMIN'))) {
      return next();
    }

    // Trích xuất target owner id
    let targetOwnerId = null;
    if (typeof ownerIdSelector === 'function') {
      targetOwnerId = ownerIdSelector(req);
    } else {
      targetOwnerId = req.params[ownerIdSelector] || req.body?.[ownerIdSelector] || req.query?.[ownerIdSelector];
    }

    // Nếu người dùng chính là chủ sở hữu
    if (targetOwnerId && String(req.user.userId) === String(targetOwnerId)) {
      return next();
    }

    return ApiResponse.error(res, {
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden: You do not have permission to access or modify this resource'
    });
  };
};

export default {
  authenticate,
  optionalAuthenticate,
  authorize,
  requireAdmin,
  requireGateAgentOrAdmin,
  requireOwnerOrAdmin
};
