import crypto from 'crypto';

/**
 * Middleware trích xuất hoặc tạo mới X-Request-Id và X-Correlation-Id
 * Tuân thủ mục 1.2 và 1.4 trong shared/docs/APIs.md
 */
export const correlationMiddleware = (req, res, next) => {
  // 1. Trích xuất Request ID từ header (ưu tiên X-Request-Id của Gateway)
  const incomingRequestId = req.headers['x-request-id'] || req.headers['x-correlation-id'];
  
  // 2. Validate hoặc sinh UUID v4 mới
  const requestId = (typeof incomingRequestId === 'string' && incomingRequestId.trim().length > 0)
    ? incomingRequestId.trim()
    : crypto.randomUUID();

  // 3. Gán vào request context để controller và logger sử dụng
  req.id = requestId;
  req.requestId = requestId;
  req.correlationId = req.headers['x-correlation-id'] || requestId;

  // 4. Luôn trả về header X-Request-Id cho phía client/Gateway
  res.setHeader('X-Request-Id', requestId);

  next();
};

export default correlationMiddleware;
