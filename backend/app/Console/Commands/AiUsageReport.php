<?php

namespace App\Console\Commands;

use App\Models\AiUsage;
use Illuminate\Console\Command;

/** Leituras pela IA por dia e quanto custaram. */
class AiUsageReport extends Command
{
    protected $signature = 'ai:usage {--days=30}';

    protected $description = 'Leituras pela IA por dia e quanto custaram (estimativa)';

    /** US$ por milhão de tokens: entrada, entrada em cache, saída (Claude Haiku 5.5, pedidos de até 100 mil tokens) */
    private const PRICES = ['claude-haiku-5-5' => [0.10, 0.01, 0.50], 'claude-sonnet-5-5' => [2, 0.10, 10], 'claude-opus-5-5' => [4, 0.20, 20]];

    public function handle(): int
    {
        $rows = AiUsage::where('created_at', '>=', now()->subDays((int) $this->option('days')))
            ->selectRaw('DATE(created_at) day, kind, model, COUNT(*) n, COUNT(DISTINCT user_id) people, SUM(input_tokens) i, SUM(cached_tokens) c, SUM(output_tokens) o')
            ->groupBy('day', 'kind', 'model')->orderBy('day')->get();
        $total = 0.0;
        $this->table(['Dia', 'Tipo', 'Modelo', 'Leituras', 'Pessoas', 'US$'], $rows->map(function ($r) use (&$total) {
            [$in, $cached, $out] = self::PRICES[$r->model] ?? [0, 0, 0];
            $cost = ($r->i * $in + $r->c * $cached + $r->o * $out) / 1_000_000;
            $total += $cost;

            return [$r->day, ['plate' => 'prato', 'label' => 'tabela', 'workout' => 'treino'][$r->kind] ?? $r->kind, $r->model, $r->n, $r->people, number_format($cost, 4)];
        }));
        $this->info('Total: US$ '.number_format($total, 4).' em '.$rows->sum('n').' leituras');

        return self::SUCCESS;
    }
}
