<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\FastingMarker;
use App\Models\FastingSetting;
use App\Services\FastingTracker;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Jejum intermitente: configuração, situação agora, histórico e marcadores manuais. */
class FastingController extends Controller
{
    public function __construct(private FastingTracker $tracker) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $s = FastingSetting::for($user);
        $now = CarbonImmutable::now();

        return response()->json([
            'settings' => [...$s->toArray(), 'accepted' => $s->accepted_at !== null],
            'plans' => FastingSetting::PLANS,
            'status' => $s->enabled ? $this->tracker->status($user, $s, $now) : null,
            'history' => $s->enabled ? $this->tracker->history($user, $s, $now) : [],
            'markers' => FastingMarker::where('user_id', $user->id)->where('at', '>=', $now->subHours(48))->orderByDesc('at')->get(),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'enabled' => ['sometimes', 'boolean'],
            'plan' => ['sometimes', Rule::in(FastingSetting::PLANS)],
            'window_start' => ['sometimes', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'accept' => ['sometimes', 'accepted'],
        ]);
        $s = FastingSetting::for($request->user());
        if (! empty($data['accept'])) {
            $s->accepted_at = now();
        }
        // Ativar exige o aviso de segurança aceito
        if (($data['enabled'] ?? false) && ! $s->accepted_at) {
            throw ValidationException::withMessages(['accept' => 'Leia e confirme o aviso antes de ativar o jejum.']);
        }
        $s->fill(collect($data)->except('accept')->all())->save();

        return $this->show($request);
    }

    /** "Parei de comer às…" / "Quebrei o jejum às…" (até 48 h atrás) */
    public function mark(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['required', Rule::in(['start', 'break'])],
            'at' => ['required', 'date', 'before_or_equal:'.now()->addMinutes(5)->toIso8601String(), 'after:'.now()->subHours(48)->toIso8601String()],
        ]);
        $marker = new FastingMarker(['kind' => $data['kind'], 'at' => CarbonImmutable::parse($data['at'])->setTimezone(config('app.timezone'))]);
        $marker->user_id = $request->user()->id;
        $marker->save();

        return $this->show($request);
    }

    public function unmark(Request $request, FastingMarker $marker): JsonResponse
    {
        abort_unless($marker->user_id === $request->user()->id, 404);
        $marker->delete();

        return $this->show($request);
    }
}
