import Redis from 'ioredis';
import env from './env.js';

/**
 * Cấu hình Redis client cho Identity & Notification Service
 * Phục vụ lưu trữ Refresh Token Whitelist, Access Token Blacklist, và Gate Agent Session
 */
export const redisClient = new Redis({
    host: env.REDIS.HOST,
    port: env.REDIS.PORT,
    password: env.REDIS.PASSWORD || undefined,
    db: env.REDIS.DB,
    retryStrategy: (times) => {
        // Thử lại tối đa 5 lần với exponential backoff
        if (times > 5) {
        console.error('[Redis] Max retry attempts reached. Could not connect to Redis');
        return null;
        }
        return Math.min(times * 100, 3000);
    },
    maxRetriesPerRequest: 3,
    lazyConnect: true
});

redisClient.on('connect', () => {
    console.log(`[Redis] Connected to Redis server at ${env.REDIS.HOST}:${env.REDIS.PORT}`);
});

redisClient.on('ready', () => {
    console.log('[Redis] Client is ready to accept commands');
});

redisClient.on('error', (err) => {
    console.error('[Redis] Connection error:', err.message);
});

redisClient.on('close', () => {
    console.warn('[Redis] Connection closed');
});

/**
 * Khởi động và kiểm tra kết nối Redis
 */
export const connectRedis = async () => {
    try {
        if (redisClient.status === 'wait' || redisClient.status === 'end') {
            await redisClient.connect();
        }
        const pingResult = await redisClient.ping();
        console.log(`[Redis] Ping response: ${pingResult}`);
    } catch (error) {
        console.error('[Redis] Initial connection failed:', error.message);
        throw error;
    }
};

export const checkRedis = async () => {
    const response = await redisClient.ping();
    if (response !== 'PONG') throw new Error('Redis ping failed');
    return true;
};

/**
 * Đóng kết nối Redis khi tắt ứng dụng
 */
export const closeRedis = async () => {
    try {
        if (redisClient.status !== 'end') await redisClient.quit();
        console.log('[Redis] Connection disconnected gracefully');
    } catch (error) {
        console.error('[Redis] Error disconnecting Redis:', error.message);
    }
};

export default redisClient;
