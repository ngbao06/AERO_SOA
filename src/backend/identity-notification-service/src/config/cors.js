/** Build a strict CORS origin callback while allowing non-browser requests. */
export const createCorsOriginValidator = (allowedOrigins = []) => {
  const allowlist = new Set(allowedOrigins);
  return (origin, callback) => {
    if (!origin || allowlist.has(origin)) return callback(null, true);
    const error = new Error('Origin is not allowed by CORS policy');
    error.statusCode = 403;
    error.code = 'CORS_ORIGIN_DENIED';
    return callback(error);
  };
};

export default createCorsOriginValidator;
