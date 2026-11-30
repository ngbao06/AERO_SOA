import { Router } from "express";
import { authController } from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  registerSchema,
  verifyEmailSchema,
  loginSchema,
  googleLoginSchema,
  googleCallbackSchema,
  refreshTokenSchema,
  logoutSchema,
} from "../dto/request/auth.request.js";
import { ApiResponse } from "../dto/response/api.response.js";

const router = Router();

// 1. Đăng ký & Kích hoạt Email
router.post("/register", validate(registerSchema), authController.register);
router.post(
  "/verify-email",
  validate(verifyEmailSchema),
  authController.verifyEmail,
);

// 2. Đăng nhập truyền thống & Google OAuth2
router.post("/login", validate(loginSchema), authController.login);
router.post("/google", validate(googleLoginSchema), authController.googleLogin);
router.get("/google", authController.startGoogleLogin);
router.get(
  ["/callback/google", "/google/callback"],
  validate(googleCallbackSchema, "query"),
  authController.googleCallback,
);
router.post(
  ["/callback/google", "/google/callback"],
  validate(googleCallbackSchema),
  authController.googleCallback,
);

// 3. Làm mới Token (hỗ trợ cả /refresh theo APIs.md và /refresh-token theo OpenAPI contract)
router.post(
  ["/refresh", "/refresh-token"],
  validate(refreshTokenSchema),
  authController.refreshToken,
);

// 4. Đăng xuất & Gateway Verification (Protected)
router.post(
  "/logout",
  authenticate,
  validate(logoutSchema),
  authController.logout,
);
router.get("/verify", authenticate, authController.verifyToken);
router.get("/verify/admin", authenticate, authController.verifyAdmin);

router.get('/health', authController.getHealth)
export default router;
