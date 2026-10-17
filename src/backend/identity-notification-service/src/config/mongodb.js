import mongoose from 'mongoose';
import env from './env.js';

/**
 * Tạo connection string cho MongoDB (identity_mongo)
 */
const getMongoUri = () => {
    if (env.MONGO.URI) {
        return env.MONGO.URI;
    }

    const { USER, PASSWORD, HOST, PORT, DB_NAME, AUTH_SOURCE } = env.MONGO;

    if (USER && PASSWORD) {
        return `mongodb://${encodeURIComponent(USER)}:${encodeURIComponent(PASSWORD)}@${HOST}:${PORT}/${DB_NAME}?authSource=${AUTH_SOURCE}`;
    }

    return `mongodb://${HOST}:${PORT}/${DB_NAME}`;
};

/**
 * Kết nối tới MongoDB (identity_mongo)
 */
export const connectMongo = async () => {
    const uri = getMongoUri();

    try {
        mongoose.connection.on('connected', () => {
        console.log(`[MongoDB] Connected successfully to database: ${env.MONGO.DB_NAME} at ${env.MONGO.HOST}:${env.MONGO.PORT}`);
        });

        mongoose.connection.on('error', (err) => {
        console.error('[MongoDB] Runtime connection error:', err.message);
        });

        mongoose.connection.on('disconnected', () => {
        console.warn('[MongoDB] Disconnected from database');
        });

        await mongoose.connect(uri, {
        autoIndex: true,
        serverSelectionTimeoutMS: 5000
        });
    } catch (error) {
        console.error(`[MongoDB] Initial connection failed to ${env.MONGO.DB_NAME}:`, error.message);
        throw error;
    }
};

export const checkMongo = async () => {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
        throw new Error('MongoDB is not connected');
    }
    await mongoose.connection.db.admin().ping();
    return true;
};

/**
 * Đóng kết nối MongoDB khi shutdown server
 */
export const closeMongo = async () => {
    try {
        await mongoose.connection.close();
        console.log('[MongoDB] Connection closed gracefully');
    } catch (error) {
        console.error('[MongoDB] Error closing connection:', error.message);
    }
};

export default mongoose;
