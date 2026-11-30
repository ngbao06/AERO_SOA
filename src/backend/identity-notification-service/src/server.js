import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { correlationMiddleware } from './middlewares/correlation.middleware.js';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware.js';
import apiRouter from './routes/index.js';
import { ApiResponse } from './dto/response/api.response.js';
import { env } from './config/env.js';
import { createCorsOriginValidator } from './config/cors.js';
import { checkDependencies } from './config/dependency-health.js';
import { metricsHandler, metricsMiddleware } from './config/metrics.js';

export const createApp = ({ readinessCheck = checkDependencies } = {}) => {
const app = express();

// 1. Bảo mật HTTP Headers với Helmet
app.use(helmet());

// 2. Cấu hình CORS
app.use(
  cors({
    origin: createCorsOriginValidator(env.CORS_ORIGINS),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Request-Id',
      'X-Correlation-Id',
      'X-CSRF-Token',
      'X-Original-Method'
    ],
    exposedHeaders: ['X-Request-Id'],
    credentials: true
  })
);

// 3. Body parsers (JSON & URL-Encoded)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 4. Gán Correlation ID & thu thập Prometheus HTTP metrics
app.use(correlationMiddleware);
app.use(metricsMiddleware);

// 5. Health, Readiness & Prometheus Metrics (Gateway / Internal Scraping)
app.get('/metrics', metricsHandler);
app.get('/health', (req, res) => {
  return ApiResponse.success(res, {
    statusCode: 200,
    message: 'Identity & Notification Service is healthy',
    data: { status: 'UP', service: 'identity-notification-service' },
    requestId: req.id
  });
});

app.get('/ready', async (req, res) => {
  const result = await readinessCheck();
  if (!result.ready) {
    return ApiResponse.error(res, {
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Identity & Notification Service is not ready',
      details: result.dependencies,
      requestId: req.id
    });
  }
  return ApiResponse.success(res, {
    statusCode: 200,
    message: 'Identity & Notification Service is ready',
    data: {
      status: 'READY',
      service: 'identity-notification-service',
      dependencies: result.dependencies
    },
    requestId: req.id
  });
});

// 6. Định tuyến API v1
app.use('/api/v1', apiRouter);

// 7. Xử lý 404 cho route không tồn tại
app.use(notFoundHandler);

// 8. Middleware xử lý lỗi tập trung toàn cục
app.use(errorHandler);

return app;
};

const app = createApp();
export default app;
