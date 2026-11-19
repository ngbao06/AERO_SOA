import amqp from 'amqplib';
import env from './env.js';

let connection = null;
let channel = null;

export const NOTIFICATION_RETRY_STAGES = [
  { queueKey: 'NOTIFICATION_RETRY_5S', routingKey: 'RETRY_5S', delayMs: 5000 },
  { queueKey: 'NOTIFICATION_RETRY_30S', routingKey: 'RETRY_30S', delayMs: 30000 },
  { queueKey: 'NOTIFICATION_RETRY_120S', routingKey: 'RETRY_120S', delayMs: 120000 }
];

const getRabbitUrl = () => {
  if (env.RABBITMQ.URL) return env.RABBITMQ.URL;
  const { USER, PASS, HOST, PORT } = env.RABBITMQ;
  return `amqp://${encodeURIComponent(USER)}:${encodeURIComponent(PASS)}@${HOST}:${PORT}`;
};

export const assertNotificationTopology = async (targetChannel) => {
  const { EVENTS, COMMANDS, DLX, NOTIFICATION_RETRY } = env.RABBITMQ.EXCHANGES;
  const queueName = env.RABBITMQ.QUEUES.NOTIFICATION_EVENTS;
  const routes = env.RABBITMQ.ROUTING_KEYS;

  await targetChannel.assertExchange(EVENTS, 'topic', { durable: true });
  if (COMMANDS) {
    await targetChannel.assertExchange(COMMANDS, 'topic', { durable: true });
  }
  await targetChannel.assertExchange(DLX, 'topic', { durable: true });
  await targetChannel.assertExchange(NOTIFICATION_RETRY, 'direct', { durable: true });
  await targetChannel.assertQueue(queueName, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': DLX,
      'x-dead-letter-routing-key': 'dead-letter.notification'
    }
  });

  for (const routingKey of [
    routes.USER_REGISTERED,
    routes.TICKET_ISSUED,
    routes.CAMPAIGN_SEND,
    routes.PAYMENT_STARTED,
    routes.PAYMENT_FAILED,
    routes.FLIGHT_EVENTS_WILDCARD,
    routes.RETRY_RETURN
  ]) {
    await targetChannel.bindQueue(queueName, EVENTS, routingKey);
  }
  await targetChannel.unbindQueue(queueName, EVENTS, 'flight.status.changed');

  for (const stage of NOTIFICATION_RETRY_STAGES) {
    const retryQueue = env.RABBITMQ.QUEUES[stage.queueKey];
    await targetChannel.assertQueue(retryQueue, {
      durable: true,
      arguments: {
        'x-message-ttl': stage.delayMs,
        'x-dead-letter-exchange': EVENTS,
        'x-dead-letter-routing-key': routes.RETRY_RETURN
      }
    });
    await targetChannel.bindQueue(retryQueue, NOTIFICATION_RETRY, routes[stage.routingKey]);
  }

  await targetChannel.assertQueue(env.RABBITMQ.QUEUES.DEAD_LETTER, { durable: true });
  await targetChannel.bindQueue(env.RABBITMQ.QUEUES.DEAD_LETTER, DLX, 'dead-letter.*');
};

export const connectRabbitMQ = async () => {
  try {
    connection = await amqp.connect(getRabbitUrl());
    channel = await connection.createConfirmChannel();
    console.log(`[RabbitMQ] Connected to message broker at ${env.RABBITMQ.HOST}:${env.RABBITMQ.PORT}`);
    await assertNotificationTopology(channel);
    console.log(`[RabbitMQ] Notification topology verified: Queue [${env.RABBITMQ.QUEUES.NOTIFICATION_EVENTS}]`);
    connection.on('error', (error) => console.error('[RabbitMQ] Connection error:', error.message));
    connection.on('close', () => console.warn('[RabbitMQ] Connection closed'));
    return { connection, channel };
  } catch (error) {
    console.error('[RabbitMQ] Failed to connect to message broker:', error.message);
    throw error;
  }
};

export const getChannel = () => {
  if (!channel) throw new Error('[RabbitMQ] Channel not initialized. Call connectRabbitMQ() first.');
  return channel;
};

export const checkRabbitMQ = async () => {
  await getChannel().checkQueue(env.RABBITMQ.QUEUES.NOTIFICATION_EVENTS);
  return true;
};

export const publishEvent = async (routingKey, message, options = {}) => {
  const eventPayload = { eventVersion: 1, occurredAt: new Date().toISOString(), ...message };
  return publishMessage(env.RABBITMQ.EXCHANGES.EVENTS, routingKey, eventPayload, options);
};

export const publishMessage = async (exchange, routingKey, message, options = {}) => {
  const targetChannel = getChannel();
  return new Promise((resolve, reject) => {
    targetChannel.publish(
      exchange,
      routingKey,
      Buffer.from(JSON.stringify(message)),
      { persistent: true, contentType: 'application/json', timestamp: Date.now(), ...options },
      (error) => {
        if (error) {
          console.error(`[RabbitMQ] Failed to publish event [${routingKey}]:`, error.message);
          reject(error);
          return;
        }
        console.log(`[RabbitMQ] Published event [${routingKey}] successfully`);
        resolve(true);
      }
    );
  });
};

export const closeRabbitMQ = async () => {
  try {
    if (channel) await channel.close();
    if (connection) await connection.close();
    channel = null;
    connection = null;
    console.log('[RabbitMQ] Connection closed gracefully');
  } catch (error) {
    console.error('[RabbitMQ] Error closing connection:', error.message);
  }
};

export default { connectRabbitMQ, getChannel, checkRabbitMQ, publishEvent, publishMessage, closeRabbitMQ };
