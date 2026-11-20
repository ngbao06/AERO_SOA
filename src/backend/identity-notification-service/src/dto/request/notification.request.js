import { z } from 'zod';

/**
 * Schema tạo Campaign Notification từ Admin (POST /api/v1/notifications/campaigns)
 * Tuân thủ APIs.md line 2060
 */
export const createCampaignSchema = z.object({
  template: z
    .string({ required_error: 'Template identifier is required' })
    .min(1, 'Template cannot be empty')
    .trim(),
  channels: z
    .array(z.enum(['EMAIL']))
    .min(1, 'At least one channel is required')
    .optional(),
  channel: z
    .enum(['EMAIL'])
    .optional(),
  audience: z
    .object({
      tiers: z.array(z.enum(['SILVER', 'GOLD', 'DIAMOND'])).optional(),
      roles: z.array(z.enum(['PASSENGER', 'ADMIN'])).optional(),
      userIds: z.array(z.string().uuid()).optional()
    })
    .optional(),
  scheduledAt: z
    .string()
    .datetime({ message: 'scheduledAt must be an ISO-8601 date string' })
    .optional(),
  title: z.string().optional(),
  data: z.record(z.any()).optional()
}).refine((data) => data.channels || data.channel, {
  message: 'Either channels array or channel field must be provided',
  path: ['channels']
});

/**
 * Schema kích hoạt gửi Campaign (POST /api/v1/notifications/campaigns/:campaignId/send)
 * Theo APIs.md line 2088: Endpoint này không yêu cầu body
 */
export const sendCampaignSchema = z.object({}).optional();

/**
 * Schema Query Parameters khi lấy danh sách notification logs (GET /api/v1/notifications)
 */
export const notificationQuerySchema = z.object({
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
  channel: z.enum(['EMAIL', 'SMS', 'PUSH']).optional(),
  status: z.enum(['SENT', 'FAILED', 'RETRYING']).optional()
});

export const campaignListQuerySchema = z.object({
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
  status: z.enum(['SCHEDULED', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED']).optional()
});

/**
 * Schema validate path params có notificationId
 */
export const notificationIdParamSchema = z.object({
  notificationId: z.string().min(1, 'Notification ID cannot be empty')
});

/**
 * Schema validate path params có campaignId
 */
export const campaignIdParamSchema = z.object({
  campaignId: z.string().uuid('Invalid campaign UUID format')
});
