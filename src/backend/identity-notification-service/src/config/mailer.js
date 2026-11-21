import nodemailer from 'nodemailer';
import env from './env.js';

/**
 * Tạo options cho Nodemailer transporter
 * Hỗ trợ Mailpit cục bộ (cổng 1025, không yêu cầu auth) hoặc SMTP Server có xác thực
 */
const transporterOptions = {
    host: env.MAILER.HOST,
    port: env.MAILER.PORT,
    secure: env.MAILER.SECURE,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    ...(env.MAILER.USER && env.MAILER.PASS
        ? {
            auth: {
            user: env.MAILER.USER,
            pass: env.MAILER.PASS
            }
        }
        : {})
};

export const transporter = nodemailer.createTransport(transporterOptions);

/**
 * Kiểm tra kết nối tới SMTP Server / Mailpit
 */
export const verifyMailer = async () => {
    try {
        await transporter.verify();
        console.log(`[Mailer] SMTP server is ready at ${env.MAILER.HOST}:${env.MAILER.PORT}`);
    } catch (error) {
        console.error(`[Mailer] Could not connect to mail server at ${env.MAILER.HOST}:${env.MAILER.PORT}:`, error.message);
        throw error;
    }
};

export const checkMailer = async () => {
    await transporter.verify();
    return true;
};

export const closeMailer = async () => {
    transporter.close();
};

/**
 * Hàm hỗ trợ gửi Email
 * @param {Object} options
 * @param {string} options.to - Địa chỉ email người nhận
 * @param {string} options.subject - Tiêu đề email
 * @param {string} [options.html] - Nội dung HTML
 * @param {string} [options.text] - Nội dung Plain text
 * @param {Array<Object>} [options.attachments] - Danh sách file đính kèm (ví dụ: e-ticket PDF)
 */
export const sendMail = async ({ to, subject, html, text, attachments = [] }) => {
    try {
        const fromAddress = env.MAILER.FROM || env.MAILER.USER;
        const info = await transporter.sendMail({
        from: fromAddress,
        replyTo: env.MAILER.FROM || undefined,
        to,
        subject,
        text,
        html,
        attachments
    });

    console.log(`[Mailer] Email sent successfully to [${to}]. MessageId: ${info.messageId}`);
        return info;
    } catch (error) {
        console.error(`[Mailer] Failed to send email to [${to}]:`, error.message);
        throw error;
    }
};

export default {
    transporter,
    verifyMailer,
    checkMailer,
    closeMailer,
    sendMail
};
