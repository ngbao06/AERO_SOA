import { checkPostgres } from './postgresql.js';
import { checkMongo } from './mongodb.js';
import { checkRedis } from './redis.js';
import { checkRabbitMQ } from './rabbitmq.js';
import { checkMailer } from './mailer.js';

const withTimeout = (promise, name, timeoutMs) =>
  Promise.race([
    promise,
    new Promise((_, reject) => {
      const timer = setTimeout(() => reject(new Error(`${name} readiness probe timed out`)), timeoutMs);
      timer.unref?.();
    })
  ]);

export const createDependencyChecker = (
  probes = {
    postgresql: checkPostgres,
    mongodb: checkMongo,
    redis: checkRedis,
    rabbitmq: checkRabbitMQ,
    smtp: checkMailer
  },
  timeoutMs = 8000
) => async () => {
  const entries = await Promise.all(
    Object.entries(probes).map(async ([name, probe]) => {
      try {
        await withTimeout(Promise.resolve().then(probe), name, timeoutMs);
        return [name, { status: 'UP' }];
      } catch (error) {
        return [name, { status: 'DOWN', reason: String(error?.message || 'Unavailable').slice(0, 200) }];
      }
    })
  );
  const dependencies = Object.fromEntries(entries);
  return {
    ready: Object.values(dependencies).every(({ status }) => status === 'UP'),
    dependencies
  };
};

export const checkDependencies = createDependencyChecker();
export default checkDependencies;
