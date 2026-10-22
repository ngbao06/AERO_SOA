<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(
            \App\Repositories\Contracts\PaymentRepositoryInterface::class,
            \App\Repositories\Postgres\PaymentRepository::class
        );

        $this->app->bind(
            \App\Repositories\Contracts\IdempotencyRepositoryInterface::class,
            \App\Repositories\Redis\IdempotencyRepository::class
        );

        $this->app->singleton(
            \App\Services\RabbitMQ\RabbitMQServiceInterface::class,
            function ($app) {
                if ($app->environment('testing')) {
                    return new \App\Services\RabbitMQ\FakeRabbitMQService();
                }
                return new \App\Services\RabbitMQ\RabbitMQService();
            }
        );
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if ($this->app->runningInConsole()) {
            $this->commands([
                \App\Console\Commands\ConsumePaymentCommandsCommand::class,
                \App\Console\Commands\ExpirePaymentsCommand::class,
                \App\Console\Commands\PublishOutboxCommand::class,
            ]);
        }
    }
}
