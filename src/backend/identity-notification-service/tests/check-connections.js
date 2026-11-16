import { connectPostgres, closePostgres } from '../src/config/postgresql.js';
import { connectMongo, closeMongo } from '../src/config/mongodb.js';
import { connectRedis, closeRedis } from '../src/config/redis.js';
import { connectRabbitMQ, closeRabbitMQ } from '../src/config/rabbitmq.js';
import { verifyMailer } from '../src/config/mailer.js';
import env from '../src/config/env.js';

console.log('================================================================');
console.log('   IDENTITY & NOTIFICATION SERVICE - HEALTH & CONNECTION TEST   ');
console.log('================================================================\n');

const results = [];

async function runTests() {
    // 1. PostgreSQL
    try {
        console.log(`[1/5] Testing PostgreSQL (${env.POSTGRES.DB_NAME} at ${env.POSTGRES.HOST}:${env.POSTGRES.PORT})...`);
        await connectPostgres();
        results.push({ service: 'PostgreSQL', status: 'SUCCESS', details: `Connected to ${env.POSTGRES.DB_NAME}` });
    } catch (err) {
        results.push({ service: 'PostgreSQL', status: 'FAILED', details: err.message });
    }

    // 2. MongoDB
    try {
        console.log(`\n[2/5] Testing MongoDB (${env.MONGO.DB_NAME} at ${env.MONGO.HOST}:${env.MONGO.PORT})...`);
        await connectMongo();
        results.push({ service: 'MongoDB', status: 'SUCCESS', details: `Connected to ${env.MONGO.DB_NAME}` });
    } catch (err) {
        results.push({ service: 'MongoDB', status: 'FAILED', details: err.message });
    }

    // 3. Redis
    try {
        console.log(`\n[3/5] Testing Redis at ${env.REDIS.HOST}:${env.REDIS.PORT}...`);
        await connectRedis();
        results.push({ service: 'Redis', status: 'SUCCESS', details: `Ping OK` });
    } catch (err) {
        results.push({ service: 'Redis', status: 'FAILED', details: err.message });
    }

    // 4. RabbitMQ
    try {
        console.log(`\n[4/5] Testing RabbitMQ Broker at ${env.RABBITMQ.HOST}:${env.RABBITMQ.PORT}...`);
        await connectRabbitMQ();
        results.push({ service: 'RabbitMQ', status: 'SUCCESS', details: `Exchange [${env.RABBITMQ.EXCHANGES.EVENTS}] verified` });
    } catch (err) {
        results.push({ service: 'RabbitMQ', status: 'FAILED', details: err.message });
    }

    // 5. Mailer
    try {
        console.log(`\n[5/5] Testing Mailer (Mailpit / SMTP) at ${env.MAILER.HOST}:${env.MAILER.PORT}...`);
        await verifyMailer();
        results.push({ service: 'Mailer', status: 'INFO', details: `Checked host ${env.MAILER.HOST}:${env.MAILER.PORT}` });
    } catch (err) {
        results.push({ service: 'Mailer', status: 'WARNING', details: err.message });
    }

    // Cleanup connections
    console.log('\nClosing test connections...');
    await closePostgres();
    await closeMongo();
    await closeRedis();
    await closeRabbitMQ();

    console.log('\n================================================================');
    console.log('                      TEST SUMMARY REPORT                       ');
    console.log('================================================================');
    console.table(results);
    console.log('================================================================\n');

    const hasFailure = results.some(r => r.status === 'FAILED');
    if (hasFailure) {
        console.log('LƯU Ý: Một số dịch vụ chưa kết nối được. Vui lòng kiểm tra Docker hoặc service tương ứng.');
    } else {
        console.log('CHÚC MỪNG: Toàn bộ cấu hình và kết nối dịch vụ đã sẵn sàng 100%!');
    }
}

runTests();
