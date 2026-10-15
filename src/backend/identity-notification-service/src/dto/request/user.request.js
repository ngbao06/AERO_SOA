import { z } from 'zod';

const phoneRegex = /^(\+?[0-9]{9,15})$/;
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]).{8,}$/;

/**
 * Schema cập nhật profile người dùng (PATCH /api/v1/users/me)
 * TUÂN THỦ APIs.md line 334 và 1243:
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
      .refine((val) => {
        const date = new Date(val);
        if (isNaN(date.getTime())) return false;
        return date.toISOString().startsWith(val);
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
    message: 'Extra fields such as id, role, status, email, deletedAt are strictly prohibited'
  });

/**
 * Schema đổi mật khẩu (POST /api/v1/users/me/change-password)
 * Hỗ trợ currentPassword theo APIs.md line 1261 (hoặc oldPassword để tương thích ngược)
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password cannot be empty').optional(),
    oldPassword: z.string().min(1).optional(),
    newPassword: z
      .string({ required_error: 'New password is required' })
      .min(8, 'New password must be at least 8 characters long')
      .regex(
        passwordRegex,
        'New password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'
      )
  })
  .refine((data) => data.currentPassword || data.oldPassword, {
    message: 'Current password is required',
    path: ['currentPassword']
  });

/**
 * Schema yêu cầu đổi email (POST /api/v1/users/me/change-email)
 * Tuân thủ APIs.md line 1274
 */
export const changeEmailSchema = z.object({
  newEmail: z
    .string({ required_error: 'New email is required' })
    .email('Invalid email address')
    .transform((val) => val.toLowerCase().trim()),
  currentPassword: z
    .string({ required_error: 'Current password is required to verify identity' })
    .min(1, 'Current password cannot be empty')
});

/**
 * Schema xác thực đổi email (POST /api/v1/users/me/verify-email-change)
 * Tuân thủ APIs.md line 1301: { "otp": "123456" }
 */
export const verifyEmailChangeSchema = z.union([
  z.object({
    otp: z
      .string({ required_error: 'OTP is required' })
      .min(4, 'OTP must be at least 4 characters')
      .max(10, 'OTP cannot exceed 10 characters')
      .trim()
  }),
  z.object({
    newEmail: z.string().email().optional(),
    code: z.string().min(4).max(10).trim()
  })
]);

/**
 * Schema Admin cập nhật quyền role (PATCH /api/v1/users/:userId/role)
 * Tuân thủ APIs.md line 1343: Chỉ cho phép gán PASSENGER hoặc GATE_AGENT (Không cho phép tự phong ADMIN)
 */
export const adminUpdateRoleSchema = z.object({
  role: z.enum(['PASSENGER', 'GATE_AGENT'], {
    required_error: 'Role is required and must be PASSENGER or GATE_AGENT'
  }),
  reason: z.string().optional()
});

/**
 * Schema Admin cập nhật trạng thái user (PATCH /api/v1/users/:userId/status)
 * Tuân thủ APIs.md line 1367
 */
export const adminUpdateStatusSchema = z.object({
  status: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE'], {
    required_error: 'Status is required and must be PENDING_VERIFICATION, ACTIVE, SUSPENDED, or INACTIVE'
  }),
  reason: z.string().optional()
});

/**
 * Schema Query Parameters khi Admin tìm kiếm/lọc user (GET /api/v1/users)
 * Hỗ trợ cả limit và pageSize theo APIs.md line 67 & 1326
 */
export const userFilterQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? Math.max(1, parseInt(val, 10)) : 1)),
  pageSize: z
    .string()
    .optional()
    .transform((val) => (val ? Math.min(100, Math.max(1, parseInt(val, 10))) : undefined)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? Math.min(100, Math.max(1, parseInt(val, 10))) : 20)),
  email: z.string().optional(),
  role: z.enum(['PASSENGER', 'GATE_AGENT', 'ADMIN']).optional(),
  status: z.enum(['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE']).optional(),
  includeDeleted: z
    .string()
    .optional()
    .transform((val) => val === 'true')
});

/**
 * Schema validate path params có userId là UUID
 */
export const userIdParamSchema = z.object({
  // Seed IDs intentionally use nil UUID variant bits, so validate the
  // canonical hexadecimal UUID shape instead of RFC variant/version bits.
  userId: z.string().regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    'Invalid user UUID format'
  )
});
