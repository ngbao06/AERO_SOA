<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        if (\Illuminate\Support\Facades\DB::getDriverName() === 'sqlite') {
            $this->createSqliteSchema();
        }
    }

    protected function createSqliteSchema(): void
    {
        \Illuminate\Support\Facades\DB::statement('CREATE TABLE IF NOT EXISTS payments (
            id VARCHAR(36) PRIMARY KEY,
            booking_id VARCHAR(36) NOT NULL,
            idempotency_key VARCHAR(100) NOT NULL,
            amount NUMERIC(12, 2) NOT NULL,
            method VARCHAR(50) NOT NULL,
            status VARCHAR(50) NOT NULL,
            provider_transaction_id VARCHAR(255),
            expires_at DATETIME NOT NULL,
            created_at DATETIME,
            updated_at DATETIME,
            deleted_at DATETIME
        )');

        \Illuminate\Support\Facades\DB::statement('CREATE TABLE IF NOT EXISTS payment_transactions (
            id VARCHAR(36) PRIMARY KEY,
            payment_id VARCHAR(36) NOT NULL,
            type VARCHAR(50) NOT NULL,
            amount NUMERIC(12, 2) NOT NULL,
            status VARCHAR(50) NOT NULL,
            provider_transaction_id VARCHAR(255),
            raw_response TEXT,
            created_at DATETIME
        )');

        \Illuminate\Support\Facades\DB::statement('CREATE TABLE IF NOT EXISTS refunds (
            id VARCHAR(36) PRIMARY KEY,
            payment_id VARCHAR(36) NOT NULL,
            amount NUMERIC(12, 2) NOT NULL,
            reason VARCHAR(255) NOT NULL,
            status VARCHAR(50) NOT NULL,
            provider_refund_id VARCHAR(255),
            created_at DATETIME,
            updated_at DATETIME,
            deleted_at DATETIME
        )');

        \Illuminate\Support\Facades\DB::statement('CREATE TABLE IF NOT EXISTS outbox_events (
            id VARCHAR(36) PRIMARY KEY,
            aggregate_type VARCHAR(100) NOT NULL,
            aggregate_id VARCHAR(36) NOT NULL,
            event_type VARCHAR(100) NOT NULL,
            event_version INTEGER NOT NULL DEFAULT 1,
            payload TEXT NOT NULL,
            status VARCHAR(50) NOT NULL DEFAULT "PENDING",
            retry_count INTEGER NOT NULL DEFAULT 0,
            error_message TEXT,
            created_at DATETIME,
            published_at DATETIME
        )');

        \Illuminate\Support\Facades\DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_provider_tx ON payments (provider_transaction_id)');
        \Illuminate\Support\Facades\DB::statement('CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_transactions_provider_tx ON payment_transactions (provider_transaction_id)');
    }
}
