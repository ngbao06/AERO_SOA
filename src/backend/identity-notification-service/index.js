import app from './src/server.js';
import { createServer } from 'node:http';
import env from './src/config/env.js';
import { connectPostgres, closePostgres } from './src/config/postgresql.js';
import { connectMongo, closeMongo } from './src/config/mongodb.js';
import { connectRedis, closeRedis } from './src/config/redis.js';
import { connectRabbitMQ, closeRabbitMQ } from './src/config/rabbitmq.js';
import { verifyMailer, closeMailer } from './src/config/mailer.js';
import { startNotificationConsumer } from './src/events/userRegistered.consumer.js';
import { websocketService } from './src/services/notification/websocket.service.js';

const PORT = env.PORT || 3000;

let server;
let shuttingDown = false;
let notificationWorker;

const closeDependencies = async () => {
  const results = await Promise.allSettled([
    closeRabbitMQ(),
    closeMailer(),
    closeRedis(),
    closeMongo(),
    closePostgres()
  ]);
  results.forEach((result) => {
    if (result.status === 'rejected') console.error('[Shutdown] Dependency close failed:', result.reason);
  });
};

const closeApplicationTransports = async () => {
  const results = await Promise.allSettled([
    notificationWorker?.close(),
    websocketService.close()
  ]);
  notificationWorker = null;
  results.forEach((result) => {
    if (result.status === 'rejected') console.error('[Shutdown] Transport close failed:', result.reason);
  });
};

const bootstrap = async () => {
  try {
    await Promise.all([
      connectPostgres(),
      connectMongo(),
      connectRedis(),
      connectRabbitMQ()
    ]);
    await verifyMailer().catch((error) => {
      console.warn('[Bootstrap] SMTP unavailable; mail delivery readiness is DOWN:', error.message);
    });
    server = createServer(app);
    websocketService.initialize(server);
    notificationWorker = await startNotificationConsumer();
  } catch (error) {
    console.error('[Bootstrap] Mandatory dependency unavailable:', error.message);
    await closeApplicationTransports();
    await closeDependencies();
    throw error;
  }

  server.listen(PORT, () => {
  console.log(`================================================================`);
  console.log(`🚀 [${env.SERVICE_NAME}] running in ${env.NODE_ENV} mode`);
  console.log(`📡 Listening on http://localhost:${PORT}`);
  console.log(`🩺 Health check: http://localhost:${PORT}/health`);
  console.log(`📚 API base: http://localhost:${PORT}/api/v1`);
  console.log(`================================================================`);
  });
  return server;
};

// Xử lý tắt ứng dụng graceful
const gracefulShutdown = async (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  await closeApplicationTransports();
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
    console.log('HTTP server closed.');
  }
  await closeDependencies();
};

process.on('SIGINT', () => gracefulShutdown('SIGINT').finally(() => process.exit(0)));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM').finally(() => process.exit(0)));

await bootstrap().catch(() => {
  process.exitCode = 1;
});

export { bootstrap, gracefulShutdown };
export default server;
