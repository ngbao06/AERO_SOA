import crypto from 'node:crypto';
import { env } from '../config/env.js';

export const ACCESS_COOKIE = 'aero_access_token';
export const REFRESH_COOKIE = 'aero_refresh_token';
export const CSRF_COOKIE = 'aero_csrf_token';

export const parseCookies = (header = '') => Object.fromEntries(
  String(header)
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const separator = part.indexOf('=');
      const name = separator >= 0 ? part.slice(0, separator) : part;
      const value = separator >= 0 ? part.slice(separator + 1) : '';
      try {
        return [name, decodeURIComponent(value)];
      } catch {
        return [name, value];
      }
    })
);

const baseCookieOptions = () => ({
  secure: env.AUTH_COOKIE.SECURE,
  sameSite: env.AUTH_COOKIE.SAME_SITE,
  path: '/',
  domain: undefined
});

export const issueAuthCookies = (res, { accessToken, refreshToken }) => {
  const csrfToken = crypto.randomBytes(32).toString('base64url');
  const base = baseCookieOptions();
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...base,
    httpOnly: true,
    maxAge: 15 * 60 * 1000
  });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...base,
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  res.cookie(CSRF_COOKIE, csrfToken, {
    ...base,
    httpOnly: false,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  return csrfToken;
};

export const clearAuthCookies = (res) => {
  const base = baseCookieOptions();
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE]) {
    res.clearCookie(name, base);
  }
};

const safeEqual = (left, right) => {
  if (typeof left !== 'string' || typeof right !== 'string' || !left || !right) return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export const validateCsrf = (req) => {
  const cookies = parseCookies(req.headers.cookie);
  return safeEqual(cookies[CSRF_COOKIE], req.headers['x-csrf-token']);
};

export const getAccessToken = (req) => {
  const cookieToken = parseCookies(req.headers.cookie)[ACCESS_COOKIE];
  const authorization = req.headers.authorization;
  if (typeof authorization === 'string' && authorization.startsWith('Bearer ')) {
    const bearerToken = authorization.slice(7).trim();
    // Gateway promotes aero_access_token to Authorization for downstream services;
    // keep transport='cookie' so mutating requests and /auth/verify still enforce CSRF.
    if (cookieToken && bearerToken === cookieToken) {
      return { token: cookieToken, transport: 'cookie' };
    }
    return { token: bearerToken, transport: 'bearer' };
  }
  return { token: cookieToken, transport: cookieToken ? 'cookie' : null };
};

export const getRefreshToken = (req) =>
  parseCookies(req.headers.cookie)[REFRESH_COOKIE] || req.body?.refreshToken;

export const requiresCsrf = (req) => {
  const originalMethod = req.method === 'GET' && req.path.endsWith('/verify')
    ? req.headers['x-original-method']
    : null;
  const method = String(originalMethod || req.method).toUpperCase();
  return !['GET', 'HEAD', 'OPTIONS'].includes(method);
};
