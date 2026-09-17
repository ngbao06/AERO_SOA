import { z } from 'zod';

/**
 * Regex kiểm tra password mạnh: tối thiểu 8 ký tự, ít nhất 1 chữ hoa, 1 chữ thường, 1 số
 */
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

/**
 * Regex số điện thoại quốc tế / Việt Nam
 */
const phoneRegex = /^(\+?[0-9]{9,15})$/;

/**
 * Schema đăng ký tài khoản (POST /api/v1/auth/register)
 */
export const registerSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .email('Invalid email address')
    .transform((val) => val.toLowerCase().trim()),
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters long')
    .regex(passwordRegex, 'Password must contain at least one uppercase letter, one lowercase letter, and one number'),
  fullName: z
    .string({ required_error: 'Full name is required' })
    .min(2, 'Full name must be at least 2 characters')
    .max(255, 'Full name cannot exceed 255 characters')
    .trim(),
  phone: z
    .string()
    .regex(phoneRegex, 'Invalid phone number format')
    .optional(),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be in YYYY-MM-DD format')
    .optional(),
  identityDocument: z
    .string()
    .min(6, 'Identity document must be at least 6 characters')
    .max(50, 'Identity document cannot exceed 50 characters')
    .optional()
});

/**
 * Schema xác thực email (POST /api/v1/auth/verify-email)
 */
export const verifyEmailSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .email('Invalid email address')
    .transform((val) => val.toLowerCase().trim()),
  code: z
    .string({ required_error: 'Verification code is required' })
    .min(4, 'Code must be at least 4 characters')
    .max(10, 'Code cannot exceed 10 characters')
    .trim()
});

/**
 * Schema đăng nhập truyền thống (POST /api/v1/auth/login)
 */
export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .email('Invalid email address')
    .transform((val) => val.toLowerCase().trim()),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password cannot be empty')
});

/**
 * Schema đăng nhập qua Google OAuth (POST /api/v1/auth/google)
 */
export const googleLoginSchema = z.object({
  idToken: z
    .string({ required_error: 'Google ID token is required' })
    .min(1, 'ID token cannot be empty')
});

/**
 * Schema làm mới token (POST /api/v1/auth/refresh)
 */
export const refreshTokenSchema = z.object({
  refreshToken: z
    .string({ required_error: 'Refresh token is required' })
    .min(1, 'Refresh token cannot be empty')
});

/**
 * Schema đăng xuất (POST /api/v1/auth/logout)
 */
export const logoutSchema = z.object({
  refreshToken: z.string().optional()
});
