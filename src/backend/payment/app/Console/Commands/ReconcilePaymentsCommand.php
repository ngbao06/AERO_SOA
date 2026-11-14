<?php

namespace App\Console\Commands;

use App\Services\Payment\ReconciliationService;
use Illuminate\Console\Command;

class ReconcilePaymentsCommand extends Command
{
    protected $signature = 'payments:reconcile
                            {--stale-minutes=0 : Only poll PROCESSING payments older than N minutes}
                            {--limit=100 : Maximum number of payments to reconcile per run}
                            {--dry-run : Report discrepancies without mutating payment status}
                            {--complete-expired : Complete expired PROCESSING payments if gateway succeeded instead of refunding}';

    protected $description = 'Reconcile payment records between Payment DB and third-party payment gateways';

    public function handle(ReconciliationService $reconciliationService): int
    {
        $staleMinutes = (int) $this->option('stale-minutes');
        $limit = (int) $this->option('limit');
        $autoResolve = !$this->option('dry-run');
        $completeExpired = (bool) $this->option('complete-expired');

        $this->info('Starting payment reconciliation...');

        $report = $reconciliationService->reconcile([
            'staleMinutes' => $staleMinutes,
            'limit' => $limit,
            'autoResolve' => $autoResolve,
            'completeExpired' => $completeExpired,
        ]);

        $this->info(sprintf(
            'Reconciliation finished: checked=%d, matched=%d, recoveredCompleted=%d, compensatedRefunded=%d, syncedFailed=%d, discrepancies=%d',
            $report['checkedCount'],
            $report['matchedCount'],
            $report['recoveredCompletedCount'],
            $report['compensatedRefundedCount'],
            $report['syncedFailedCount'],
            $report['discrepancyCount']
        ));

        return self::SUCCESS;
    }
}
