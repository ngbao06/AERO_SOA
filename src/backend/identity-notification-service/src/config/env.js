import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Lấy đường dẫn thư mục hiện tại theo chuẩn ES Module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Process environment has highest priority. The service-local file fills missing
// values first, then the monorepo root file fills any remaining values.
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: false, quiet: true });
dotenv.config({ path: path.resolve(__dirname, '../../../../../.env'), override: false, quiet: true });

export const parseCorsOrigins = (value) =>
    String(value || '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);

export const env = {
    // App & Server (Hỗ trợ cả IDENTITY_PORT và PORT)
    NODE_ENV: process.env.NODE_ENV,
    PORT: parseInt(process.env.IDENTITY_PORT || process.env.PORT, 10),
    SERVICE_NAME: 'identity-notification-service',
    CLIENT_URL: process.env.CLIENT_URL,
    ADMIN_URL: process.env.ADMIN_URL,
    CORS_ORIGINS: parseCorsOrigins(process.env.CORS_ORIGINS),
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,
    AUTH_COOKIE: {
        SECURE: process.env.COOKIE_SECURE
            ? process.env.COOKIE_SECURE === 'true'
            : process.env.NODE_ENV === 'production',
        SAME_SITE: process.env.COOKIE_SAME_SITE || 'lax'
    },

    // JWT (Hỗ trợ cả JWT_SECRET và JWT_ACCESS_SECRET)
    JWT: {
        ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || process.env.JWT_EXPIRES_IN,
        REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN,
        PRIVATE_KEY: process.env.JWT_PRIVATE_KEY ? process.env.JWT_PRIVATE_KEY.replace(/\\n/g, '\n') : '',
        PUBLIC_KEY: process.env.JWT_PUBLIC_KEY ? process.env.JWT_PUBLIC_KEY.replace(/\\n/g, '\n') : '',
        AUDIENCE: process.env.JWT_AUDIENCE
    },

    // PostgreSQL Database (Hỗ trợ cả POSTGRES_IDENTITY_* và POSTGRES_*)
    POSTGRES: {
        HOST: process.env.POSTGRES_HOST,
        PORT: parseInt(process.env.POSTGRES_PORT, 10),
        DB_NAME: process.env.POSTGRES_IDENTITY_DB || process.env.POSTGRES_DB,
        USER: process.env.POSTGRES_IDENTITY_USER || process.env.POSTGRES_USER,
        PASSWORD: process.env.POSTGRES_IDENTITY_PASSWORD || process.env.POSTGRES_PASSWORD,
        LOGGING: process.env.POSTGRES_LOGGING === 'true',
        POOL: {
            MAX: parseInt(process.env.POSTGRES_POOL_MAX || '10', 10),
            MIN: parseInt(process.env.POSTGRES_POOL_MIN || '0', 10),
            ACQUIRE: 30000,
            IDLE: 10000
        }
    },

    // MongoDB Database (Hỗ trợ cả MONGO_IDENTITY_* và MONGO_*)
    MONGO: {
        HOST: process.env.MONGO_HOST,
        PORT: parseInt(process.env.MONGO_PORT, 10),
        DB_NAME: process.env.MONGO_IDENTITY_DB || process.env.MONGO_DB,
        USER: process.env.MONGO_IDENTITY_USER || process.env.MONGO_USER,
        PASSWORD: process.env.MONGO_IDENTITY_PASSWORD || process.env.MONGO_PASSWORD,
        AUTH_SOURCE: process.env.MONGO_AUTH_SOURCE,
        URI: process.env.MONGO_URI
    },

    // Redis
    REDIS: {
        HOST: process.env.REDIS_HOST,
        PORT: parseInt(process.env.REDIS_PORT, 10),
        PASSWORD: process.env.REDIS_PASSWORD,
        DB: parseInt(process.env.REDIS_DB || process.env.IDENTITY_REDIS_DB || '0', 10)
    },

    // RabbitMQ
    RABBITMQ: {
        HOST: process.env.RABBITMQ_HOST,
        PORT: parseInt(process.env.RABBITMQ_PORT, 10),
        USER: process.env.RABBITMQ_DEFAULT_USER || process.env.RABBITMQ_USER,
        PASS: process.env.RABBITMQ_DEFAULT_PASS || process.env.RABBITMQ_PASS,
        URL: process.env.RABBITMQ_URL,
        EXCHANGES: {
            EVENTS: process.env.RABBITMQ_EXCHANGE || 'aero.saga.events',
            COMMANDS: process.env.RABBITMQ_COMMANDS_EXCHANGE || 'aero.saga.commands',
            DLX: process.env.RABBITMQ_DLX_EXCHANGE || 'aero.dlx',
            NOTIFICATION_RETRY: process.env.RABBITMQ_NOTIFICATION_RETRY_EXCHANGE || 'aero.notification.retry'
        },
        QUEUES: {
            NOTIFICATION_EVENTS: process.env.RABBITMQ_QUEUE_NOTIFICATION || 'notification.events.queue',
            NOTIFICATION_RETRY_5S: process.env.RABBITMQ_NOTIFICATION_RETRY_5S_QUEUE || 'notification.retry.5s.queue',
            NOTIFICATION_RETRY_30S: process.env.RABBITMQ_NOTIFICATION_RETRY_30S_QUEUE || 'notification.retry.30s.queue',
            NOTIFICATION_RETRY_120S: process.env.RABBITMQ_NOTIFICATION_RETRY_120S_QUEUE || 'notification.retry.120s.queue',
            DEAD_LETTER: process.env.RABBITMQ_DEAD_LETTER_QUEUE || 'dead.letter.queue'
        },
        ROUTING_KEYS: {
            TICKET_ISSUED: process.env.RABBITMQ_ROUTING_KEY_TICKET_ISSUED || 'ticket.issued',
            USER_REGISTERED: process.env.RABBITMQ_ROUTING_KEY_USER_REGISTERED || 'identity.user.registered',
            CAMPAIGN_SEND: process.env.RABBITMQ_ROUTING_KEY_CAMPAIGN_SEND || 'notification.campaign.send',
            VOUCHER_ASSIGNED: process.env.RABBITMQ_ROUTING_KEY_VOUCHER_ASSIGNED || 'loyalty.voucher.assigned',
            PAYMENT_STARTED: process.env.RABBITMQ_ROUTING_KEY_PAYMENT_STARTED || 'payment.started',
            PAYMENT_FAILED: process.env.RABBITMQ_ROUTING_KEY_PAYMENT_FAILED || 'payment.failed',
            FLIGHT_STATUS_CHANGED: process.env.RABBITMQ_ROUTING_KEY_FLIGHT_STATUS_CHANGED || 'flight.status.changed',
            FLIGHT_DEPARTED: process.env.RABBITMQ_ROUTING_KEY_FLIGHT_DEPARTED || 'flight.departed',
            FLIGHT_COMPLETED: process.env.RABBITMQ_ROUTING_KEY_FLIGHT_COMPLETED || 'flight.completed',
            FLIGHT_EVENTS_WILDCARD: process.env.RABBITMQ_ROUTING_KEY_FLIGHT_WILDCARD || 'flight.#',
            RETRY_5S: 'notification.retry.5s',
            RETRY_30S: 'notification.retry.30s',
            RETRY_120S: 'notification.retry.120s',
            RETRY_RETURN: 'notification.retry.return'
        }
    },

    NOTIFICATION_WORKER: {
        ENABLED: process.env.NOTIFICATION_WORKER_ENABLED !== 'false',
        PREFETCH: parseInt(process.env.NOTIFICATION_WORKER_PREFETCH || '10', 10),
        MAX_RETRIES: parseInt(process.env.NOTIFICATION_MAX_RETRIES || '3', 10),
        RETRY_DELAYS_MS: (process.env.NOTIFICATION_RETRY_DELAYS_MS || '5000,30000,120000')
            .split(',')
            .map((value) => parseInt(value.trim(), 10))
    },

    EMAIL_VERIFICATION_URL: process.env.EMAIL_VERIFICATION_URL,

    // Mailer (Nodemailer - Mailpit / SMTP)
    MAILER: {
        HOST: process.env.SMTP_HOST,
        PORT: parseInt(process.env.SMTP_PORT, 10),
        SECURE: process.env.SMTP_SECURE === 'true',
        USER: process.env.SMTP_USER,
        PASS: process.env.SMTP_PASS,
        FROM: process.env.MAIL_FROM
    },

    // Google OAuth
    GOOGLE: {
        CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
        CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
        REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI
    },

    // Internal service-to-service communication (Database-per-Service)
    INTERNAL: {
        BOOKING_SERVICE_URL: (process.env.BOOKING_SERVICE_URL || 'http://booking-seat-service:8082').replace(/\/+$/, ''),
        LOYALTY_SERVICE_URL: (process.env.LOYALTY_SERVICE_URL || 'http://loyalty-voucher-service:8084').replace(/\/+$/, ''),
        SERVICE_SECRET: process.env.INTERNAL_SERVICE_SECRET || ''
    }
};

export default env;
