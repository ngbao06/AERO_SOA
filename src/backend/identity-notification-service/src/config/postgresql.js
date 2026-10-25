import { Sequelize } from 'sequelize';
import env from './env.js';

/**
 * Khởi tạo kết nối Sequelize tới PostgreSQL (identity_db)
 */
export const sequelize = new Sequelize(
    env.POSTGRES.DB_NAME,
    env.POSTGRES.USER,
    env.POSTGRES.PASSWORD,
    {
        host: env.POSTGRES.HOST,
        port: env.POSTGRES.PORT,
        dialect: 'postgres',
        logging: env.POSTGRES.LOGGING ? console.log : false,
        pool: {
        max: env.POSTGRES.POOL.MAX,
        min: env.POSTGRES.POOL.MIN,
        acquire: env.POSTGRES.POOL.ACQUIRE,
        idle: env.POSTGRES.POOL.IDLE
        },
        define: {
        timestamps: true,
        underscored: true,
        paranoid: true // Hỗ trợ deletedAt theo thiết kế Database_Design.md
        }
    }
);

/**
 * Kiểm tra và xác thực kết nối PostgreSQL
 */
export const connectPostgres = async () => {
    try {
        await sequelize.authenticate();
        console.log(`[PostgreSQL] Connected successfully to database: ${env.POSTGRES.DB_NAME} at ${env.POSTGRES.HOST}:${env.POSTGRES.PORT}`);
    } catch (error) {
        console.error(`[PostgreSQL] Connection failed to ${env.POSTGRES.DB_NAME}:`, error.message);
        throw error;
    }
};

export const checkPostgres = async () => {
    await sequelize.authenticate();
    return true;
};

/**
 * Đóng kết nối PostgreSQL khi shutdown server
 */
export const closePostgres = async () => {
    try {
        await sequelize.close();
        console.log('[PostgreSQL] Connection closed gracefully');
    } catch (error) {
        console.error('[PostgreSQL] Error closing connection:', error.message);
    }
};

export default sequelize;
