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
        if (!\Illuminate\Database\Query\Builder::hasMacro('skipLocked')) {
            \Illuminate\Database\Query\Builder::macro('skipLocked', function () {
                /** @var \Illuminate\Database\Query\Builder $this */
                $connection = $this->getConnection();
                if ($connection instanceof \Illuminate\Database\Connection && $connection->getDriverName() === 'pgsql') {
                    return $this->lock('FOR UPDATE SKIP LOCKED');
                }
                return $this->lockForUpdate();
            });
        }

        \Illuminate\Database\Eloquent\Builder::macro('skipLocked', function () {
            /** @var \Illuminate\Database\Eloquent\Builder $this */
            $connection = $this->getQuery()->getConnection();
            if ($connection instanceof \Illuminate\Database\Connection && $connection->getDriverName() === 'pgsql') {
                return $this->lock('FOR UPDATE SKIP LOCKED');
            }
            return $this->lockForUpdate();
        });

        if ($this->app->runningInConsole()) {
            $this->commands([
                \App\Console\Commands\ConsumePaymentCommandsCommand::class,
                \App\Console\Commands\ExpirePaymentsCommand::class,
                \App\Console\Commands\PublishOutboxCommand::class,
                \App\Console\Commands\ReconcilePaymentsCommand::class,
            ]);
        }

        try {
            $logger = \Illuminate\Support\Facades\Log::getLogger();
            if ($logger instanceof \Monolog\Logger) {
                (new \App\Logging\SanitizeLogProcessor())->attachToMonolog($logger);
            }
        } catch (\Throwable) {
            // Ignore if logger is mocked or not Monolog
        }
    }
}
