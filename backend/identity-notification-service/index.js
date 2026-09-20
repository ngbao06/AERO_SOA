import app from './src/server.js';
import env from './src/config/env.js';

const PORT = env.PORT || 3000;

const server = app.listen(PORT, () => {
  console.log(`================================================================`);
  console.log(`🚀 [${env.SERVICE_NAME}] running in ${env.NODE_ENV} mode`);
  console.log(`📡 Listening on http://localhost:${PORT}`);
  console.log(`🩺 Health check: http://localhost:${PORT}/health`);
  console.log(`📚 API base: http://localhost:${PORT}/api/v1`);
  console.log(`================================================================`);
});

// Xử lý tắt ứng dụng graceful
const gracefulShutdown = (signal) => {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  server.close(() => {
    console.log('HTTP server closed.');
    process.exit(0);
  });
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

export default server;