import { authService } from "../services/auth/auth.service.js";
import { ApiResponse } from "../dto/response/api.response.js";
import { env } from "../config/env.js";
import {
  toRegisterResponse,
  toVerifyEmailResponse,
  toLoginResponse,
  toTokenRefreshResponse,
} from "../dto/response/auth.response.js";
import {
  clearAuthCookies,
  getRefreshToken,
  issueAuthCookies,
  validateCsrf,
} from "../security/auth-session.js";

const getClientMeta = (req) => ({
  ip: req.ip || req.connection?.remoteAddress,
  userAgent: req.headers["user-agent"],
  correlationId: req.correlationId || req.id,
  causationId: req.id,
});

const googleCookieName = "aero_google_oauth";
const googleCookieOptions = {
  httpOnly: true,
  secure: env.AUTH_COOKIE.SECURE,
  sameSite: "lax",
  path: "/api/v1/auth",
};

/**
 * Controller xử lý luồng Xác thực (Authentication)
 * Tuân thủ Section 4.1 trong AI_RULES.md
 */
export class AuthController {
  constructor(service = authService) {
    this.authService = service;
  }

  register = async (req, res, next) => {
    try {
      const result = await this.authService.register(
        req.body,
        getClientMeta(req),
      );
      return ApiResponse.success(res, {
        statusCode: 201,
        message: "Registration successful",
        data: toRegisterResponse(result.user),
      });
    } catch (error) {
      next(error);
    }
  };

  verifyEmail = async (req, res, next) => {
    try {
      const result = await this.authService.verifyEmail(req.body);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: "Email verified successfully",
        data: toVerifyEmailResponse(result),
      });
    } catch (error) {
      next(error);
    }
  };

  login = async (req, res, next) => {
    try {
      const result = await this.authService.login(req.body, getClientMeta(req));
      issueAuthCookies(res, result);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: "Login successful",
        data: toLoginResponse(result),
      });
    } catch (error) {
      next(error);
    }
  };

  startGoogleLogin = async (req, res, next) => {
    try {
      const clientReturnUrl = env.CLIENT_URL || "http://localhost";
      const { url, browserToken } = await this.authService.startGoogleLogin(
        null,
        clientReturnUrl,
      );
      res.setHeader("Cache-Control", "no-store");
      res.cookie(googleCookieName, browserToken, {
        ...googleCookieOptions,
        maxAge: 600000,
      });
      return res.redirect(302, url);
    } catch (error) {
      next(error);
    }
  };

  googleCallback = async (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.clearCookie(googleCookieName, googleCookieOptions);
    try {
      const browserToken = req.headers.cookie?.match(
        /(?:^|;\s*)aero_google_oauth=([A-Za-z0-9_-]{43})(?:;|$)/,
      )?.[1];
      const dto = req.method === "GET" ? req.query : req.body;
      const result = await this.authService.googleCallback(
        dto,
        browserToken,
        getClientMeta(req),
      );
      const responseData = toLoginResponse(result);
      issueAuthCookies(res, result);

      if (req.method === "GET") {
        const clientRedirectUrl = env.CLIENT_URL || "http://localhost";
        const target = `${clientRedirectUrl.replace(/\/+$/, "")}/?auth=success`;
        return res.redirect(302, target);
      }

      return ApiResponse.success(res, {
        statusCode: 200,
        message: "Google login successful",
        data: responseData,
      });
    } catch (error) {
      if (req.method === "GET") {
        const clientRedirectUrl = env.CLIENT_URL || "http://localhost";
        const target = `${clientRedirectUrl.replace(/\/+$/, "")}/?authError=${encodeURIComponent(error.message || "Google authentication failed")}`;
        return res.redirect(302, target);
      }
      next(error);
    }
  };

  googleLogin = async (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const result = await this.authService.googleLogin(
        req.body,
        getClientMeta(req),
      );
      issueAuthCookies(res, result);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: "Google login successful",
        data: toLoginResponse(result),
      });
    } catch (error) {
      next(error);
    }
  };

  refreshToken = async (req, res, next) => {
    try {
      if (!validateCsrf(req)) {
        return ApiResponse.error(res, {
          statusCode: 403,
          code: "CSRF_VALIDATION_FAILED",
          message: "Missing or invalid CSRF token",
        });
      }
      const result = await this.authService.refreshToken(
        getRefreshToken(req),
        getClientMeta(req),
      );
      issueAuthCookies(res, result);
      return ApiResponse.success(res, {
        statusCode: 200,
        message: "Token refreshed successfully",
        data: toTokenRefreshResponse(result),
      });
    } catch (error) {
      next(error);
    }
  };

  logout = async (req, res, next) => {
    try {
      await this.authService.logout(req.user, getRefreshToken(req));
      clearAuthCookies(res);
      res.setHeader("Clear-Site-Data", '"cookies", "storage", "cache"');
      return ApiResponse.success(res, { statusCode: 204 });
    } catch (error) {
      next(error);
    }
  };

  verifyToken = async (req, res, next) => {
    try {
      const verified = await this.authService.verifyToken(req.user);
      res.setHeader("X-User-Id", verified.userId);
      res.setHeader("X-User-Roles", verified.role);
      res.setHeader("X-User-Role", verified.role);
      if (verified.jti || req.user?.jti) {
        res.setHeader("X-Token-Jti", verified.jti || req.user.jti);
      }

      return ApiResponse.success(res, {
        statusCode: 200,
        message: "Token verified successfully",
        data: verified,
      });
    } catch (error) {
      next(error);
    }
  };

  verifyAdmin = async (req, res, next) => {
    if (!req.user?.roles?.includes("ADMIN")) {
      return ApiResponse.error(res, {
        statusCode: 403,
        code: "FORBIDDEN",
        message: "ADMIN role is required",
      });
    }
    return this.verifyToken(req, res, next);
  };

  getHealth = (req, res) => {
    
  }
}

export const authController = new AuthController();
export default authController;
