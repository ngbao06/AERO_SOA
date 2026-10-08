/**
 * Central DTO Export
 * Phân biệt rõ ràng giữa Request Schemas (Validation) và Response Mappers (Serialization)
 */

// 1. Response Envelope
export { ApiResponse } from './response/api.response.js';

// 2. Request DTOs (Zod Schemas)
export * from './request/auth.request.js';
export * from './request/user.request.js';
export * from './request/notification.request.js';

// 3. Response DTOs (Data Mappers & Sanitizers)
export * from './response/auth.response.js';
export * from './response/user.response.js';
export * from './response/notification.response.js';
