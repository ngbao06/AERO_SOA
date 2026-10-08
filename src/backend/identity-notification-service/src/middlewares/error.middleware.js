import { ApiResponse } from '../dto/response/api.response.js';

/**
 * Lớp lỗi chuẩn AppError phục vụ ném lỗi nghiệp vụ trong Controllers/Services
 */
export class AppError extends Error {
  /**
   * @param {string} message - Thông báo lỗi
   * @param {number} [statusCode=500] - HTTP Status code
   * @param {string} [code='INTERNAL_ERROR'] - Mã lỗi nghiệp vụ chuẩn APIs.md
   * @param {Array<Object>} [details=[]] - Chi tiết lỗi (field, issue)
   */
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = []) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Middleware bắt lỗi toàn cục (Global Error Handler)
 * Tuân thủ Section 2.2 và 2.3 trong shared/docs/APIs.md
 */
export const errorHandler = (err, req, res, next) => {
  const requestId = req.id || req.requestId || req.headers['x-request-id'] || null;

  // 1. Xử lý lỗi cú pháp JSON trong request body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return ApiResponse.error(res, {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Malformed JSON payload in request body',
      details: [{ field: 'body', issue: 'Syntax error in JSON string' }],
      requestId
    });
  }

  // 2. Xử lý lỗi Zod validation nếu lọt qua middleware
  if (err.name === 'ZodError') {
    const issues = err.issues || err.errors || [];
    const details = issues.map((issue) => ({
      field: issue.path.join('.') || String(issue.path[0]) || 'body',
      issue: issue.message
    }));

    return ApiResponse.error(res, {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details,
      requestId
    });
  }

  // 3. Xử lý AppError (Custom business error)
  if (err instanceof AppError) {
    return ApiResponse.error(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
      requestId
    });
  }

  // 4. Xử lý lỗi JWT nếu chưa bắt ở middleware
  if (err.name === 'JsonWebTokenError') {
    return ApiResponse.error(res, {
      statusCode: 401,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Invalid access token',
      requestId
    });
  }

  if (err.name === 'TokenExpiredError') {
    return ApiResponse.error(res, {
      statusCode: 401,
      code: 'TOKEN_EXPIRED',
      message: 'Access token has expired',
      requestId
    });
  }

  // 5. Lỗi không mong đợi (Internal Server Error)
  // Ghi log chi tiết ra console server nhưng TUYỆT ĐỐI không trả stack trace cho client
  console.error(`[UnhandledError] [RequestId: ${requestId}]:`, err);

  return ApiResponse.error(res, {
    statusCode: err.statusCode || 500,
    code: err.code || 'INTERNAL_ERROR',
    message: 'An unexpected internal error occurred. Please contact system administrator.',
    details: [],
    requestId
  });
};

/**
 * Middleware xử lý Route Not Found (404)
 */
export const notFoundHandler = (req, res) => {
  const requestId = req.id || req.requestId || req.headers['x-request-id'] || null;

  return ApiResponse.error(res, {
    statusCode: 404,
    code: 'RESOURCE_NOT_FOUND',
    message: `Endpoint ${req.method} ${req.originalUrl} not found`,
    details: [],
    requestId
  });
};

export default { errorHandler, notFoundHandler, AppError };
