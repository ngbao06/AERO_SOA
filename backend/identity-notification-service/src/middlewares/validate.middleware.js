import { ApiResponse } from '../dto/response/api.response.js';

/**
 * Gán dữ liệu đã transform vào request an toàn (đặc biệt trong Express 5.x với req.query)
 */
const assignRequestData = (req, source, data) => {
  try {
    req[source] = data;
  } catch {
    Object.defineProperty(req, source, {
      value: data,
      writable: true,
      configurable: true,
      enumerable: true
    });
  }
};

/**
 * Middleware validate request sử dụng Zod schema
 * Tuân thủ Section 2.2 và 2.3 trong shared/docs/APIs.md
 * 
 * @param {import('zod').ZodSchema | { body?: import('zod').ZodSchema, query?: import('zod').ZodSchema, params?: import('zod').ZodSchema }} schemaOrOptions
 * @param {'body' | 'query' | 'params'} [source='body'] - Nguồn dữ liệu cần validate nếu truyền schema đơn
 */
export const validate = (schemaOrOptions, source = 'body') => {
  return (req, res, next) => {
    // Trường hợp truyền đối tượng đa nguồn: { body: ..., query: ..., params: ... }
    if (
      typeof schemaOrOptions === 'object' &&
      ('body' in schemaOrOptions || 'query' in schemaOrOptions || 'params' in schemaOrOptions)
    ) {
      const sources = ['params', 'query', 'body'];
      for (const src of sources) {
        const schema = schemaOrOptions[src];
        if (schema) {
          const result = schema.safeParse(req[src]);
          if (!result.success) {
            const issues = result.error.issues || result.error.errors || [];
            const details = issues.map((err) => ({
              field: err.path.join('.') || String(err.path[0]) || src,
              issue: err.message
            }));

            return ApiResponse.error(res, {
              statusCode: 400,
              code: 'VALIDATION_ERROR',
              message: `Invalid request ${src}`,
              details
            });
          }
          assignRequestData(req, src, result.data);
        }
      }
      return next();
    }

    // Trường hợp truyền schema đơn kèm tên nguồn source
    const result = schemaOrOptions.safeParse(req[source]);

    if (!result.success) {
      const issues = result.error.issues || result.error.errors || [];
      const details = issues.map((err) => ({
        field: err.path.join('.') || String(err.path[0]) || source,
        issue: err.message
      }));

      return ApiResponse.error(res, {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: `Invalid request ${source}`,
        details
      });
    }

    // Gán dữ liệu đã validate & transform lại vào request
    assignRequestData(req, source, result.data);
    next();
  };
};

export default validate;
