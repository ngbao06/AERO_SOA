import { z } from 'zod';

/**
 * Schema tạo Campaign Notification từ Admin (POST /api/v1/notifications/campaigns)
 */
export const createCampaignSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .min(3, 'Title must be at least 3 characters')
    .max(255, 'Title cannot exceed 255 characters')
    .trim(),
  channel: z.enum(['EMAIL', 'SMS', 'PUSH'], {
    required_error: 'Channel must be EMAIL, SMS, or PUSH'
  }),
  template: z
    .string({ required_error: 'Template identifier is required' })
    .min(1, 'Template cannot be empty')
    .trim(),
  targetRole: z
    .enum(['PASSENGER', 'GATE_AGENT', 'ADMIN'])
    .optional(),
  targetUserIds: z
    .array(z.string().uuid('Invalid user UUID'))
    .optional(),
  data: z
    .record(z.any())
    .optional()
});

/**
 * Schema kích hoạt gửi Campaign (POST /api/v1/notifications/campaigns/:campaignId/send)
 */
export const sendCampaignSchema = z.object({
  scheduledAt: z
    .string()
    .datetime({ message: 'scheduledAt must be an ISO 8601 date string' })
    .optional()
});

/**
 * Schema Query Parameters khi lấy danh sách notification logs (GET /api/v1/notifications)
 */
export const notificationQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? Math.max(1, parseInt(val, 10)) : 1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? Math.min(100, Math.max(1, parseInt(val, 10))) : 20)),
  channel: z.enum(['EMAIL', 'SMS', 'PUSH']).optional(),
  status: z.enum(['SENT', 'FAILED', 'RETRYING']).optional()
});
