<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\File;
use RuntimeException;

class ArchivePaymentLogsCommand extends Command
{
    protected $signature = 'payments:archive-logs
                            {--path= : Override the log directory}
                            {--retention-days= : Days to retain compressed archives}';

    protected $description = 'Compress rotated Payment logs and remove only archives beyond retention';

    public function handle(): int
    {
        $directory = (string) ($this->option('path') ?: storage_path('logs'));
        $retentionDays = max(1, (int) ($this->option('retention-days') ?: config('logging.archive_days', 90)));

        File::ensureDirectoryExists($directory);

        $today = Carbon::now()->startOfDay();
        $retentionCutoff = $today->copy()->subDays($retentionDays)->getTimestamp();
        $compressed = 0;
        $removed = 0;

        foreach (File::glob($directory . DIRECTORY_SEPARATOR . 'laravel-*.log') ?: [] as $source) {
            if (File::lastModified($source) >= $today->getTimestamp()) {
                continue;
            }

            $archive = $source . '.gz';
            if (File::exists($archive)) {
                continue;
            }

            $temporaryArchive = $archive . '.tmp';

            try {
                $this->compress($source, $temporaryArchive);
                File::move($temporaryArchive, $archive);
                File::delete($source);
                $compressed++;
            } catch (\Throwable $failure) {
                File::delete($temporaryArchive);
                report($failure);
                $this->error("Failed to archive {$source}");

                return self::FAILURE;
            }
        }

        foreach (File::glob($directory . DIRECTORY_SEPARATOR . 'laravel-*.log.gz') ?: [] as $archive) {
            if (File::lastModified($archive) < $retentionCutoff) {
                File::delete($archive);
                $removed++;
            }
        }

        $this->info("Log archive complete: compressed={$compressed}, removedExpired={$removed}");

        return self::SUCCESS;
    }

    private function compress(string $source, string $destination): void
    {
        $input = fopen($source, 'rb');
        $output = gzopen($destination, 'wb9');

        if ($input === false || $output === false) {
            if (is_resource($input)) {
                fclose($input);
            }
            if (is_resource($output)) {
                gzclose($output);
            }
            throw new RuntimeException('Unable to open log archive streams');
        }

        try {
            while (!feof($input)) {
                $chunk = fread($input, 1024 * 1024);
                if ($chunk === false || gzwrite($output, $chunk) === false) {
                    throw new RuntimeException('Unable to write compressed log archive');
                }
            }
        } finally {
            fclose($input);
            gzclose($output);
        }
    }
}
