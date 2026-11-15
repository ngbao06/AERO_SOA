<?php

namespace App\Services\Security;

use Throwable;

/**
 * Financial & Customer PII Data Masker for Payment Service Logs and Audit Trails.
 *
 * Ensures compliance with PCI-DSS / financial logging standards by redacting or masking:
 * - Cryptographic signatures, webhook hashes, secrets, API keys, JWTs, and auth tokens
 * - Card numbers (PAN), bank account numbers, CVV/CVC, PIN, and OTP codes
 * - Customer PII (email, phone number, identity document/CCCD/Passport, full name)
 */
class SensitiveDataMasker
{
    public const REDACTED = '[REDACTED]';

    /**
     * Normalized keys (lowercase, alphanumeric only) that must be completely redacted.
     *
     * @var array<int, string>
     */
    private const SECRET_AND_SIGNATURE_KEYS = [
        'signature',
        'vnpsecurehash',
        'vnpsecurehashtype',
        'xprovidersignature',
        'providersignature',
        'webhooksecret',
        'hashsecret',
        'secretkey',
        'secret',
        'accesskey',
        'apikey',
        'privatekey',
        'publickey',
        'jwtsecret',
        'jwtpublickey',
        'password',
        'passwd',
        'pwd',
        'token',
        'accesstoken',
        'refreshtoken',
        'idtoken',
        'jwt',
        'authorization',
        'xinternalsecret',
        'internalsecret',
        'cvv',
        'cvc',
        'cvv2',
        'cid',
        'pin',
        'otp',
        'rawsignature',
        'rawhash',
    ];

    /**
     * Normalized keys representing payment card numbers (PAN) or bank account numbers.
     *
     * @var array<int, string>
     */
    private const CARD_AND_ACCOUNT_KEYS = [
        'cardnumber',
        'cardno',
        'pan',
        'creditcard',
        'debitcard',
        'vnpcardnumber',
        'accountnumber',
        'accountno',
        'bankaccount',
        'bankaccountnumber',
        'iban',
        'senderaccount',
        'receiveraccount',
        'sourceaccount',
    ];

    /**
     * Normalized keys representing email addresses.
     *
     * @var array<int, string>
     */
    private const EMAIL_KEYS = [
        'email',
        'customeremail',
        'payeremail',
        'useremail',
        'vnpbillemail',
        'vnpinvemail',
        'contactemail',
    ];

    /**
     * Normalized keys representing phone numbers.
     *
     * @var array<int, string>
     */
    private const PHONE_KEYS = [
        'phone',
        'phonenumber',
        'mobile',
        'tel',
        'telephone',
        'customerphone',
        'payerphone',
        'vnpbillmobile',
        'vnpinvmobile',
        'contactphone',
    ];

    /**
     * Normalized keys representing national ID / passport / identity documents.
     *
     * @var array<int, string>
     */
    private const IDENTITY_KEYS = [
        'identitydocument',
        'idnumber',
        'nationalid',
        'cccd',
        'cmnd',
        'passport',
        'passportnumber',
        'taxcode',
        'vnptaxcode',
    ];

    /**
     * Normalized keys representing customer or cardholder full names.
     *
     * @var array<int, string>
     */
    private const NAME_KEYS = [
        'fullname',
        'customername',
        'cardholder',
        'cardholdername',
        'accountname',
        'passengername',
        'vnpbillfirstname',
        'vnpbilllastname',
        'vnpinvcustomer',
    ];

    /**
     * Recursively mask sensitive keys and string values within an array.
     *
     * @param array<mixed> $data
     * @return array<mixed>
     */
    public static function maskArray(array $data): array
    {
        $masked = [];

        foreach ($data as $key => $value) {
            if (is_string($key) && self::isSecretKey($key)) {
                $masked[$key] = self::REDACTED;
                continue;
            }

            if (is_string($key) && self::isCardOrAccountKey($key) && (is_string($value) || is_numeric($value))) {
                $masked[$key] = self::maskCardOrAccount((string) $value);
                continue;
            }

            if (is_string($key) && self::isEmailKey($key) && is_string($value)) {
                $masked[$key] = self::maskEmail($value);
                continue;
            }

            if (is_string($key) && self::isPhoneKey($key) && (is_string($value) || is_numeric($value))) {
                $masked[$key] = self::maskPhone((string) $value);
                continue;
            }

            if (is_string($key) && self::isIdentityKey($key) && (is_string($value) || is_numeric($value))) {
                $masked[$key] = self::maskIdentity((string) $value);
                continue;
            }

            if (is_string($key) && self::isNameKey($key) && is_string($value)) {
                $masked[$key] = self::maskName($value);
                continue;
            }

            $masked[$key] = self::maskValue($value);
        }

        return $masked;
    }

    /**
     * Mask any arbitrary value (array, string, Throwable, object, scalar).
     */
    public static function maskValue(mixed $value): mixed
    {
        if (is_array($value)) {
            return self::maskArray($value);
        }

        if (is_string($value)) {
            return self::maskString($value);
        }

        if ($value instanceof Throwable) {
            return [
                'exception' => get_class($value),
                'message' => self::maskString($value->getMessage()),
                'code' => $value->getCode(),
                'location' => basename($value->getFile()) . ':' . $value->getLine(),
            ];
        }

        if (is_object($value)) {
            if (method_exists($value, 'toArray')) {
                return self::maskArray((array) $value->toArray());
            }
            if ($value instanceof \JsonSerializable) {
                $serialized = $value->jsonSerialize();
                return is_array($serialized) ? self::maskArray($serialized) : self::maskValue($serialized);
            }
        }

        return $value;
    }

    /**
     * Mask sensitive patterns embedded inside free-text strings or URLs.
     */
    public static function maskString(string $text): string
    {
        if ($text === '') {
            return '';
        }

        // 1. Mask query string parameters for signatures, hashes, keys, tokens, passwords, CVV
        $text = (string) preg_replace(
            '/([?&]|^)(vnp_SecureHash|vnp_SecureHashType|signature|accessKey|secretKey|hashSecret|token|access_token|refresh_token|password|cvv|cvc)=([^&\s"\']+)/i',
            '$1$2=' . self::REDACTED,
            $text
        );

        // 2. Mask Bearer tokens
        $text = (string) preg_replace(
            '/\bBearer\s+[A-Za-z0-9\-._~+\/]+=*/i',
            'Bearer ' . self::REDACTED,
            $text
        );

        // 3. Mask raw JWT tokens (header.payload.signature)
        $text = (string) preg_replace(
            '/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/',
            '[REDACTED_JWT]',
            $text
        );

        // 4. Mask JSON key-value pairs for secret/signature keys inside serialized strings
        $text = (string) preg_replace(
            '/"(vnp_SecureHash|signature|accessKey|secretKey|hashSecret|password|token|accessToken|refreshToken|cvv|X-Provider-Signature|X-Internal-Secret)"\s*:\s*"[^"]*"/i',
            '"$1":"' . self::REDACTED . '"',
            $text
        );

        // 5. Mask Napas (9704...) or Visa/Mastercard/Amex/JCB PAN numbers in text (13-19 digits, optional spaces/dashes)
        $text = (string) preg_replace_callback(
            '/\b(?:9704\d{12,15}|(?:4\d{3}|5[1-5]\d{2}|3[47]\d{2}|6(?:011|5\d{2}))[\s\-]?\d{4}[\s\-]?\d{4}[\s\-]?\d{1,7})\b/',
            fn (array $matches) => self::maskCardOrAccount($matches[0]),
            $text
        );

        return $text;
    }

    /**
     * Mask card number (PAN) or bank account number: keep first 4 and last 4 characters.
     */
    public static function maskCardOrAccount(string $value): string
    {
        $clean = preg_replace('/[\s\-]/', '', trim($value)) ?? '';
        $len = strlen($clean);

        if ($len === 0) {
            return '';
        }

        if ($len <= 4) {
            return str_repeat('*', $len);
        }

        if ($len <= 8) {
            return str_repeat('*', $len - 2) . substr($clean, -2);
        }

        $prefix = substr($clean, 0, 4);
        $suffix = substr($clean, -4);
        $middleLength = max(4, $len - 8);

        return $prefix . str_repeat('*', $middleLength) . $suffix;
    }

    /**
     * Mask email address: e.g. "nguyenvana@example.com" -> "ng***a@example.com".
     */
    public static function maskEmail(string $email): string
    {
        $email = trim($email);
        if (!str_contains($email, '@')) {
            return self::REDACTED;
        }

        [$local, $domain] = explode('@', $email, 2);
        $len = strlen($local);

        if ($len <= 2) {
            $maskedLocal = substr($local, 0, 1) . '***';
        } else {
            $maskedLocal = substr($local, 0, 2) . '***' . substr($local, -1);
        }

        return $maskedLocal . '@' . $domain;
    }

    /**
     * Mask phone number: keep first 3 and last 3 digits, mask middle digits.
     */
    public static function maskPhone(string $phone): string
    {
        $clean = trim($phone);
        $len = strlen($clean);

        if ($len <= 4) {
            return str_repeat('*', max(4, $len));
        }

        if ($len <= 7) {
            return substr($clean, 0, 2) . str_repeat('*', $len - 4) . substr($clean, -2);
        }

        return substr($clean, 0, 3) . str_repeat('*', $len - 6) . substr($clean, -3);
    }

    /**
     * Mask national ID / CCCD / Passport: mask all but last 3-4 characters.
     */
    public static function maskIdentity(string $identity): string
    {
        $clean = trim($identity);
        $len = strlen($clean);

        if ($len <= 4) {
            return str_repeat('*', max(4, $len));
        }

        $visible = min(4, (int) floor($len / 3));
        return str_repeat('*', $len - $visible) . substr($clean, -$visible);
    }

    /**
     * Mask customer or cardholder full name: keep first character of each word.
     */
    public static function maskName(string $name): string
    {
        $trimmed = trim($name);
        if ($trimmed === '') {
            return '';
        }

        $parts = preg_split('/\s+/u', $trimmed) ?: [$trimmed];
        $maskedParts = array_map(function (string $part): string {
            $len = mb_strlen($part, 'UTF-8');
            if ($len <= 1) {
                return '*';
            }
            return mb_substr($part, 0, 1, 'UTF-8') . str_repeat('*', min(4, $len - 1));
        }, $parts);

        return implode(' ', $maskedParts);
    }

    private static function normalizeKey(string $key): string
    {
        return strtolower((string) preg_replace('/[^a-zA-Z0-9]/', '', $key));
    }

    private static function isSecretKey(string $key): bool
    {
        $normalized = self::normalizeKey($key);
        if (in_array($normalized, self::SECRET_AND_SIGNATURE_KEYS, true)) {
            return true;
        }

        return str_contains($normalized, 'secret')
            || str_contains($normalized, 'signature')
            || str_contains($normalized, 'securehash')
            || str_contains($normalized, 'password')
            || str_contains($normalized, 'privatekey')
            || str_contains($normalized, 'accesskey');
    }

    private static function isCardOrAccountKey(string $key): bool
    {
        $normalized = self::normalizeKey($key);
        return in_array($normalized, self::CARD_AND_ACCOUNT_KEYS, true);
    }

    private static function isEmailKey(string $key): bool
    {
        $normalized = self::normalizeKey($key);
        return in_array($normalized, self::EMAIL_KEYS, true);
    }

    private static function isPhoneKey(string $key): bool
    {
        $normalized = self::normalizeKey($key);
        return in_array($normalized, self::PHONE_KEYS, true);
    }

    private static function isIdentityKey(string $key): bool
    {
        $normalized = self::normalizeKey($key);
        return in_array($normalized, self::IDENTITY_KEYS, true);
    }

    private static function isNameKey(string $key): bool
    {
        $normalized = self::normalizeKey($key);
        return in_array($normalized, self::NAME_KEYS, true);
    }
}
