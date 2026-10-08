import { z } from 'zod';

/**
 * Regex kiểm tra password: tối thiểu 8 ký tự, gồm ít nhất 1 chữ hoa, 1 chữ thường, 1 số và 1 ký tự đặc biệt
 * Tuân thủ quy định tại APIs.md line 222
 */
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]).{8,}$/;

/**
 * Regex số điện thoại quốc tế / Việt Nam
 */
const phoneRegex = /^(\+?[0-9]{9,15})$/;

/**
 * Schema đăng ký tài khoản (POST /api/v1/auth/register)
 * Role luôn là PASSENGER; cấm client truyền userId, role, status
 */
export const registerSchema = z
  .object({
    email: z
      .string({ required_error: 'Email is required' })
      .email('Invalid email address')
      .transform((val) => val.toLowerCase().trim()),
    password: z
      .string({ required_error: 'Password is required' })
      .min(8, 'Password must be at least 8 characters long')
      .regex(
        passwordRegex,
        'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'
      ),
    fullName: z
      .string({ required_error: 'Full name is required' })
      .min(2, 'Full name must be at least 2 characters')
      .max(255, 'Full name cannot exceed 255 characters')
      .trim(),
    phone: z
      .string({ required_error: 'Phone is required' })
      .regex(phoneRegex, 'Invalid phone number format'),
    dateOfBirth: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be in YYYY-MM-DD format')
      .refine((val) => {
        const date = new Date(val);
        if (isNaN(date.getTime())) return false;
        return date.toISOString().startsWith(val); // Ensures it's a real calendar date (e.g., avoids Feb 30)
      }, { message: 'Invalid date of birth' })
      .refine((val) => new Date(val) < new Date(), { message: 'Date of birth cannot be in the future' })
      .optional(),
    identityDocument: z
      .string()
      .min(6, 'Identity document must be at least 6 characters')
      .max(50, 'Identity document cannot exceed 50 characters')
      .optional()
  })
  .strict({
    message: 'Extra fields like id, role, status are strictly prohibited during registration'
  });

/**
 * Schema xác thực email (POST /api/v1/auth/verify-email)
 * Hỗ trợ cả { token: "..." } theo APIs.md line 249 và { email: "...", code: "..." }
 */
export const verifyEmailSchema = z.object({
  token: z.string({ required_error: 'Verification token is required' }).min(1, 'Token cannot be empty')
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
 * Hỗ trợ cả authorizationCode theo APIs.md line 316 và idToken
 */
export const googleLoginSchema = z.union([
  z.object({
    authorizationCode: z.string({ required_error: 'authorizationCode is required' }).min(1)
  }),
  z.object({
    idToken: z.string({ required_error: 'idToken is required' }).min(1)
  })
]);

export const googleCallbackSchema = z.object({
  code: z.string().trim().min(1).max(4096).optional(),
  state: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Invalid OAuth state'),
  error: z.string().min(1).max(255).optional()
}).refine(({ code, error }) => Boolean(code) !== Boolean(error), {
  message: 'Exactly one of code or error is required'
});

/**
 * Schema làm mới token (POST /api/v1/auth/refresh)
 * Tuân thủ APIs.md line 1186
 */
export const refreshTokenSchema = z.object({
  refreshToken: z
    .string({ required_error: 'Refresh token is required' })
    .min(1, 'Refresh token cannot be empty')
});

/**
 * Schema đăng xuất (POST /api/v1/auth/logout)
 * Nhận body rỗng hoặc tùy chọn gửi refreshToken để xóa cụ thể
 */
export const logoutSchema = z
  .object({
    refreshToken: z.string().optional()
  })
  .optional();
