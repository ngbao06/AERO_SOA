<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (!Schema::hasTable('payments')) {
            Schema::create('payments', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('booking_id')->index();
                $table->string('idempotency_key', 100);
                $table->decimal('amount', 12, 2);
                $table->string('method', 50);
                $table->string('status', 50)->default('PROCESSING');
                $table->string('provider_transaction_id', 255)->nullable();
                $table->text('checkout_url')->nullable();
                $table->timestamp('expires_at');
                $table->timestamps();
                $table->softDeletes();

                $table->unique('idempotency_key', 'uq_payments_idempotency_active');
                $table->index(['booking_id', 'status'], 'idx_payments_booking_status');
            });
        } else {
            if (!Schema::hasColumn('payments', 'checkout_url')) {
                Schema::table('payments', function (Blueprint $table) {
                    $table->text('checkout_url')->nullable();
                });
            }
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
