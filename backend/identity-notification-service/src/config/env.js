import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Lấy đường dẫn thư mục hiện tại theo chuẩn ES Module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Nạp file .env từ thư mục gốc service, nếu không có sẽ nạp từ thư mục gốc Monorepo
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

export const env = {
    // App & Server (Hỗ trợ cả IDENTITY_PORT và PORT)
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: parseInt(process.env.IDENTITY_PORT || process.env.PORT || '3000', 10),
    SERVICE_NAME: 'identity-notification-service',
    CLIENT_URL: process.env.CLIENT_URL || `http://${process.env.GATEWAY_HOST || 'localhost'}:${process.env.CLIENT_PORT || 5173}`,
    ADMIN_URL: process.env.ADMIN_URL || `http://${process.env.GATEWAY_HOST || 'localhost'}:${process.env.ADMIN_PORT || 5174}`,
    CORS_ORIGINS: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : ['http://localhost:5173', 'http://localhost:5174'],
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || 'super_secret_32_byte_key_for_aes_',

    // JWT (Hỗ trợ cả JWT_SECRET và JWT_ACCESS_SECRET)
    JWT: {
        ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'super_secret_jwt_key_for_aero_soa_dev_2026',
        ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || process.env.JWT_EXPIRES_IN || '15m',
        REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET || 'super_secret_jwt_key_for_aero_soa_dev_2026',
        REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
        PRIVATE_KEY: process.env.JWT_PRIVATE_KEY ? process.env.JWT_PRIVATE_KEY.replace(/\\n/g, '\n') : '',
        PUBLIC_KEY: process.env.JWT_PUBLIC_KEY ? process.env.JWT_PUBLIC_KEY.replace(/\\n/g, '\n') : '',
        AUDIENCE: process.env.JWT_AUDIENCE || 'aero-client'
    },

    // PostgreSQL Database (Hỗ trợ cả POSTGRES_IDENTITY_* và POSTGRES_*)
    POSTGRES: {
        HOST: process.env.POSTGRES_HOST || 'localhost',
        PORT: parseInt(process.env.POSTGRES_PORT || '5432', 10),
        DB_NAME: process.env.POSTGRES_IDENTITY_DB || process.env.POSTGRES_DB || 'identity_db',
        USER: process.env.POSTGRES_IDENTITY_USER || process.env.POSTGRES_USER || 'identity_user',
        PASSWORD: process.env.POSTGRES_IDENTITY_PASSWORD || process.env.POSTGRES_PASSWORD || 'identity_dev_secret_123',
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
        HOST: process.env.MONGO_HOST || 'localhost',
        PORT: parseInt(process.env.MONGO_PORT || '27017', 10),
        DB_NAME: process.env.MONGO_IDENTITY_DB || process.env.MONGO_DB || 'identity_mongo',
        USER: process.env.MONGO_IDENTITY_USER || process.env.MONGO_USER || 'identity_service_user',
        PASSWORD: process.env.MONGO_IDENTITY_PASSWORD || process.env.MONGO_PASSWORD || 'identity_mongo_secret_123',
        AUTH_SOURCE: process.env.MONGO_AUTH_SOURCE || 'admin',
        URI: process.env.MONGO_URI || null
    },

    // Redis
    REDIS: {
        HOST: process.env.REDIS_HOST || 'localhost',
        PORT: parseInt(process.env.REDIS_PORT || '6379', 10),
        PASSWORD: process.env.REDIS_PASSWORD || undefined,
        DB: parseInt(process.env.REDIS_DB || '0', 10)
    },

    // RabbitMQ
    RABBITMQ: {
        HOST: process.env.RABBITMQ_HOST || 'localhost',
        PORT: parseInt(process.env.RABBITMQ_PORT || '5672', 10),
        USER: process.env.RABBITMQ_DEFAULT_USER || process.env.RABBITMQ_USER || 'aero_admin',
        PASS: process.env.RABBITMQ_DEFAULT_PASS || process.env.RABBITMQ_PASS || 'rabbit_dev_secret_123',
        URL: process.env.RABBITMQ_URL || null,
        EXCHANGES: {
            EVENTS: process.env.RABBITMQ_EXCHANGE || 'aero.events',
            COMMANDS: 'aero.commands',
            DLX: process.env.RABBITMQ_DLX_EXCHANGE || 'aero.dlx'
        },
        QUEUES: {
            NOTIFICATION_EVENTS: process.env.RABBITMQ_QUEUE_NOTIFICATION || 'notification.events.queue',
            DEAD_LETTER: 'dead.letter.queue'
        },
        ROUTING_KEYS: {
            TICKET_ISSUED: process.env.RABBITMQ_ROUTING_KEY_TICKET_ISSUED || 'ticket.issued',
            FLIGHT_STATUS_CHANGED: 'flight.status.changed',
            USER_REGISTERED: process.env.RABBITMQ_ROUTING_KEY_USER_REGISTERED || 'identity.user.registered'
        }
    },

    // Mailer (Nodemailer - Mailpit / SMTP)
    MAILER: {
        HOST: process.env.SMTP_HOST || 'localhost',
        PORT: parseInt(process.env.SMTP_PORT || '1025', 10),
        SECURE: process.env.SMTP_SECURE === 'true',
        USER: process.env.SMTP_USER || '',
        PASS: process.env.SMTP_PASS || '',
        FROM: process.env.MAIL_FROM || 'AERO Airlines <no-reply@aero.vn>'
    },

    // Google OAuth
    GOOGLE: {
        CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
        CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
        REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI || ''
    }
};

export default env;
