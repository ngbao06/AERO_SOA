import amqp from 'amqplib';
import env from './env.js';

let connection = null;
let channel = null;

/**
 * Lấy RabbitMQ connection URL
 */
const getRabbitUrl = () => {
    if (env.RABBITMQ.URL) {
        return env.RABBITMQ.URL;
    }
    const { USER, PASS, HOST, PORT } = env.RABBITMQ;
    return `amqp://${encodeURIComponent(USER)}:${encodeURIComponent(PASS)}@${HOST}:${PORT}`;
};

/**
 * Kết nối RabbitMQ và thiết lập Topology (Exchange, Queue, DLQ, Bindings)
 * Tuân thủ cấu hình định nghĩa tại infrastructure/message-broker/definitions.json
 */
export const connectRabbitMQ = async () => {
    const url = getRabbitUrl();

    try {
        connection = await amqp.connect(url);
        channel = await connection.createConfirmChannel();

        console.log(`[RabbitMQ] Connected to message broker at ${env.RABBITMQ.HOST}:${env.RABBITMQ.PORT}`);

        // 1. Khởi tạo Exchanges (Topic, Durable)
        const { EVENTS, DLX } = env.RABBITMQ.EXCHANGES;
        await channel.assertExchange(EVENTS, 'topic', { durable: true });
        await channel.assertExchange(DLX, 'topic', { durable: true });

        // 2. Khởi tạo Notification Queue kèm liên kết Dead Letter Exchange (DLX)
        const queueName = env.RABBITMQ.QUEUES.NOTIFICATION_EVENTS;
        await channel.assertQueue(queueName, {
        durable: true,
        arguments: {
            'x-dead-letter-exchange': DLX,
            'x-dead-letter-routing-key': 'dead-letter.notification'
        }
        });

        // 3. Bind routing keys vào queue
        await channel.bindQueue(queueName, EVENTS, env.RABBITMQ.ROUTING_KEYS.TICKET_ISSUED);
        await channel.bindQueue(queueName, EVENTS, env.RABBITMQ.ROUTING_KEYS.FLIGHT_STATUS_CHANGED);

        console.log(`[RabbitMQ] Topology verified: Exchange [${EVENTS}], Queue [${queueName}]`);

        // Xử lý sự kiện ngắt kết nối
        connection.on('error', (err) => {
        console.error('[RabbitMQ] Connection error:', err.message);
        });

        connection.on('close', () => {
        console.warn('[RabbitMQ] Connection closed');
        });

        return { connection, channel };
    } catch (error) {
        console.error('[RabbitMQ] Failed to connect to message broker:', error.message);
        throw error;
    }
};

/**
 * Lấy channel đang hoạt động
 */
export const getChannel = () => {
    if (!channel) {
        throw new Error('[RabbitMQ] Channel not initialized. Call connectRabbitMQ() first.');
    }
    return channel;
};

/**
 * Publish sự kiện lên RabbitMQ Topic Exchange
 * @param {string} routingKey - Routing key (ví dụ: identity.user.registered)
 * @param {Object} message - Payload của event
 * @param {Object} [options={}] - Custom headers / correlation metadata
 */
export const publishEvent = async (routingKey, message, options = {}) => {
    const ch = getChannel();
    const exchange = env.RABBITMQ.EXCHANGES.EVENTS;

    const eventPayload = {
        eventVersion: '1.0',
        occurredAt: new Date().toISOString(),
        ...message
    };

    const buffer = Buffer.from(JSON.stringify(eventPayload));

    return new Promise((resolve, reject) => {
        ch.publish(
        exchange,
        routingKey,
        buffer,
        {
            persistent: true,
            contentType: 'application/json',
            timestamp: Date.now(),
            ...options
        },
        (err) => {
            if (err) {
            console.error(`[RabbitMQ] Failed to publish event [${routingKey}]:`, err.message);
            return reject(err);
            }
            console.log(`[RabbitMQ] Published event [${routingKey}] successfully`);
            resolve(true);
        }
        );
    });
};

/**
 * Đóng kết nối RabbitMQ
 */
export const closeRabbitMQ = async () => {
    try {
        if (channel) await channel.close();
        if (connection) await connection.close();
        console.log('[RabbitMQ] Connection closed gracefully');
    } catch (error) {
        console.error('[RabbitMQ] Error closing connection:', error.message);
    }
};

export default {
    connectRabbitMQ,
    getChannel,
    publishEvent,
    closeRabbitMQ
};
