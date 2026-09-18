import { z } from 'zod';

const phoneRegex = /^(\+?[0-9]{9,15})$/;
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

/**
 * Schema cập nhật profile người dùng (PATCH /api/v1/users/me)
 * TUÂN THỦ APIs.md line 334:
 * Chỉ nhận fullName, phone, dateOfBirth, identityDocument.
 * .strict() sẽ từ chối bất kỳ field nào khác (như id, role, status, email, deletedAt).
 */
export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .min(2, 'Full name must be at least 2 characters')
      .max(255, 'Full name cannot exceed 255 characters')
      .trim()
      .optional(),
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
  })
  .strict({
    message: 'Extra fields such as id, role, status, email, deletedAt are strictly prohibited'
  });

/**
 * Schema đổi mật khẩu (POST /api/v1/users/me/change-password)
 */
export const changePasswordSchema = z.object({
  oldPassword: z.string({ required_error: 'Current password is required' }).min(1),
  newPassword: z
    .string({ required_error: 'New password is required' })
    .min(8, 'New password must be at least 8 characters long')
    .regex(passwordRegex, 'New password must contain at least one uppercase letter, one lowercase letter, and one number')
});

/**
 * Schema yêu cầu đổi email (POST /api/v1/users/me/change-email)
 */
export const changeEmailSchema = z.object({
  newEmail: z
    .string({ required_error: 'New email is required' })
    .email('Invalid email address')
    .transform((val) => val.toLowerCase().trim())
});

/**
 * Schema xác thực đổi email (POST /api/v1/users/me/verify-email-change)
 */
export const verifyEmailChangeSchema = z.object({
  newEmail: z
    .string({ required_error: 'New email is required' })
    .email('Invalid email address')
    .transform((val) => val.toLowerCase().trim()),
  code: z
    .string({ required_error: 'Verification code is required' })
    .min(4, 'Code must be at least 4 characters')
    .max(10, 'Code cannot exceed 10 characters')
    .trim()
});

/**
 * Schema Admin cập nhật quyền role (PATCH /api/v1/users/:userId/role)
 */
export const adminUpdateRoleSchema = z.object({
  role: z.enum(['PASSENGER', 'GATE_AGENT', 'ADMIN'], {
    required_error: 'Role is required and must be PASSENGER, GATE_AGENT, or ADMIN'
  })
});

/**
 * Schema Admin cập nhật trạng thái user (PATCH /api/v1/users/:userId/status)
 */
export const adminUpdateStatusSchema = z.object({
  status: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE'], {
    required_error: 'Status is required and must be PENDING_VERIFICATION, ACTIVE, SUSPENDED, or INACTIVE'
  })
});

/**
 * Schema Query Parameters khi Admin tìm kiếm/lọc user (GET /api/v1/users)
 */
export const userFilterQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? Math.max(1, parseInt(val, 10)) : 1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? Math.min(100, Math.max(1, parseInt(val, 10))) : 20)),
  email: z.string().optional(),
  role: z.enum(['PASSENGER', 'GATE_AGENT', 'ADMIN']).optional(),
  status: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE']).optional()
});
