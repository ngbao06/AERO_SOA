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
        if (!Schema::hasTable('refunds')) {
            Schema::create('refunds', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('payment_id');
                $table->decimal('amount', 12, 2);
                $table->string('reason', 255);
                $table->string('status', 50)->default('PENDING');
                $table->string('provider_refund_id', 255)->nullable();
                $table->timestamps();
                $table->softDeletes();

                $table->unique('payment_id', 'uq_refunds_payment_id_active');
                $table->index('status', 'idx_refunds_status');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('refunds');
    }
};
