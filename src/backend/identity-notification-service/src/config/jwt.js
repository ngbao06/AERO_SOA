import jwt from 'jsonwebtoken';
import { env } from './env.js';

/**
 * Cấu hình và tiện ích ký/giải mã JWT theo chuẩn quy định tại AI_RULES.md (Mục 5)
 * - Access Token: Ký HS256/RS256, TTL 15m (900s), chứa claims: sub, userId, email, role, roles, jti, iss
 * - Refresh Token: TTL 7d (604800s), chứa claims: sub, userId, tokenId
 */
export const JWT_CONFIG = {
    ISSUER: 'aero-identity-service',
    AUDIENCE: env.JWT.AUDIENCE,
    ACCESS_PRIVATE_KEY: env.JWT.PRIVATE_KEY,
    ACCESS_PUBLIC_KEY: env.JWT.PUBLIC_KEY,
    ACCESS_EXPIRES_IN: env.JWT.ACCESS_EXPIRES_IN || '15m',
    ACCESS_TTL_SECONDS: 900, // 15 phút
    REFRESH_PRIVATE_KEY: env.JWT.PRIVATE_KEY,
    REFRESH_PUBLIC_KEY: env.JWT.PUBLIC_KEY,
    REFRESH_EXPIRES_IN: env.JWT.REFRESH_EXPIRES_IN || '7d',
    REFRESH_TTL_SECONDS: 604800, // 7 ngày
    ALGORITHM: 'RS256'
};

const requireKey = (key, name) => {
    if (!key) throw new Error(`${name} is required; AERO authentication only supports RS256`);
    return key;
};

/**
 * Ký Access Token
 * @param {Object} payload
 * @param {string} payload.userId - User ID
 * @param {string} payload.email - User email
 * @param {string} payload.role - User primary role
 * @param {string[]} [payload.roles] - User roles list
 * @param {string} payload.jti - Unique JWT Token ID (UUID)
 * @returns {string} Signed JWT Access Token
 */
export const signAccessToken = ({ userId, email, role, roles = null, jti }) => {
    const userRoles = Array.isArray(roles) && roles.length > 0 ? roles : [role];
    return jwt.sign(
        {
        sub: userId,
        userId,
        email,
        role,
        roles: userRoles,
        jti
        },
        requireKey(JWT_CONFIG.ACCESS_PRIVATE_KEY, 'JWT_PRIVATE_KEY'),
        {
        expiresIn: JWT_CONFIG.ACCESS_EXPIRES_IN,
        issuer: JWT_CONFIG.ISSUER,
        ...(JWT_CONFIG.AUDIENCE && { audience: JWT_CONFIG.AUDIENCE }),
        algorithm: 'RS256'
        }
    );
};

/**
 * Ký Refresh Token
 * @param {Object} payload
 * @param {string} payload.userId - User ID
 * @param {string} payload.tokenId - Unique Refresh Token ID (UUID)
 * @returns {string} Signed JWT Refresh Token
 */
export const signRefreshToken = ({ userId, tokenId }) => {
    return jwt.sign(
        {
        sub: userId,
        userId,
        tokenId
        },
        requireKey(JWT_CONFIG.REFRESH_PRIVATE_KEY, 'JWT_PRIVATE_KEY'),
        {
        expiresIn: JWT_CONFIG.REFRESH_EXPIRES_IN,
        issuer: JWT_CONFIG.ISSUER,
        ...(JWT_CONFIG.AUDIENCE && { audience: JWT_CONFIG.AUDIENCE }),
        algorithm: 'RS256'
        }
    );
};

/**
 * Xác minh Access Token
 * @param {string} token
 * @returns {Object} Decoded payload
 */
export const verifyAccessToken = (token) => {
    return jwt.verify(
        token, 
        requireKey(JWT_CONFIG.ACCESS_PUBLIC_KEY, 'JWT_PUBLIC_KEY'),
        {
            issuer: JWT_CONFIG.ISSUER,
            ...(JWT_CONFIG.AUDIENCE && { audience: JWT_CONFIG.AUDIENCE }),
            algorithms: ['RS256']
        }
    );
};

/**
 * Xác minh Refresh Token
 * @param {string} token
 * @returns {Object} Decoded payload
 */
export const verifyRefreshToken = (token) => {
    return jwt.verify(
        token, 
        requireKey(JWT_CONFIG.REFRESH_PUBLIC_KEY, 'JWT_PUBLIC_KEY'),
        {
            issuer: JWT_CONFIG.ISSUER,
            ...(JWT_CONFIG.AUDIENCE && { audience: JWT_CONFIG.AUDIENCE }),
            algorithms: ['RS256']
        }
    );
};

/**
 * Giải mã token mà không verify chữ ký (dùng cho debug hoặc kiểm tra hạn)
 * @param {string} token
 * @returns {Object|null}
 */
export const decodeToken = (token) => {
    return jwt.decode(token);
};

export default {
    JWT_CONFIG,
    signAccessToken,
    signRefreshToken,
    verifyAccessToken,
    verifyRefreshToken,
    decodeToken
};
