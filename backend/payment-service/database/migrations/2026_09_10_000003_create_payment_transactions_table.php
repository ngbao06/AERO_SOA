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
        if (!Schema::hasTable('payment_transactions')) {
            Schema::create('payment_transactions', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('payment_id')->index();
                $table->string('type', 50); // PAYMENT, REFUND
                $table->decimal('amount', 12, 2);
                $table->string('status', 50)->default('PENDING'); // PENDING, SUCCESS, FAILED
                $table->string('provider_transaction_id', 255)->nullable()->index();
                $table->json('raw_response')->nullable();
                $table->timestamp('created_at')->useCurrent();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('payment_transactions');
    }
};
