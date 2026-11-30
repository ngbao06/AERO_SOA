import { generateKeyPairSync } from 'node:crypto';

process.env.NODE_ENV ||= 'test';
if (!process.env.JWT_PRIVATE_KEY || !process.env.JWT_PUBLIC_KEY) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' }
  });
  process.env.JWT_PRIVATE_KEY = privateKey;
  process.env.JWT_PUBLIC_KEY = publicKey;
}
process.env.JWT_ACCESS_EXPIRES_IN ||= '15m';
process.env.JWT_REFRESH_EXPIRES_IN ||= '7d';
process.env.ENCRYPTION_KEY ||= 'test-32-byte-encryption-key-0000';
process.env.CORS_ORIGINS ||= 'http://localhost:3000,http://localhost:5173';
process.env.EMAIL_VERIFICATION_URL ||= 'http://localhost:5173/verify-email';
process.env.MAIL_FROM ||= 'noreply@aerosoa.local';
process.env.COOKIE_SECURE ||= 'false';
