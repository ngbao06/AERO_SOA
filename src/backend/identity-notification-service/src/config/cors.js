export const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost',
  'http://localhost:80',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1',
  'http://127.0.0.1:80',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'https://aerosoa.com'
];

const LOCALHOST_PATTERN = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;

/** Build a strict CORS origin callback while allowing non-browser requests. */
export const createCorsOriginValidator = (allowedOrigins = []) => {
  const customOrigins = Array.isArray(allowedOrigins) ? allowedOrigins : [];
  const allowlist = new Set([...DEFAULT_ALLOWED_ORIGINS, ...customOrigins]);
  return (origin, callback) => {
    if (!origin || allowlist.has('*') || allowlist.has(origin) || LOCALHOST_PATTERN.test(origin)) {
      return callback(null, true);
    }
    const error = new Error('Origin is not allowed by CORS policy');
    error.statusCode = 403;
    error.code = 'CORS_ORIGIN_DENIED';
    return callback(error);
  };
};

export default createCorsOriginValidator;
