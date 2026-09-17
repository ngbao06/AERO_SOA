import { ApiResponse } from '../dto/response/api.response.js';

/**
 * Middleware validate request sử dụng Zod schema
 * @param {import('zod').ZodSchema} schema - Zod schema để validate
 * @param {'body' | 'query' | 'params'} [source='body'] - Nguồn dữ liệu cần validate trên request
 */
export const validate = (schema, source = 'body') => {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const details = result.error.errors.map((err) => ({
        field: err.path.join('.') || err.path[0] || source,
        issue: err.message
      }));

      return ApiResponse.error(res, {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details
      });
    }

    // Gán dữ liệu đã validate & transform lại vào request
    req[source] = result.data;
    next();
  };
};
