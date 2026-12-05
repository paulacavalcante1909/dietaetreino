<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\NotificationSetting;
use App\Models\PushSubscription;
use App\Models\WaterLog;
use App\Services\PushSender;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Lembretes: preferências, aparelhos inscritos (Web Push e app Android), teste e "+250 ml" direto da notificação. */
class NotificationController extends Controller
{
    private const HM = 'regex:/^([01]\d|2[0-3]):[0-5]\d$/';

    public function show(Request $request, PushSender $sender): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'settings' => NotificationSetting::for($user),
            'public_key' => config('services.webpush.public_key'),
            'available' => $sender->webConfigured(),
            'native_available' => $sender->nativeConfigured(),
            'devices' => PushSubscription::where('user_id', $user->id)->count(),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'meals' => ['sometimes', 'boolean'],
            'meals_lead' => ['sometimes', 'integer', Rule::in([5, 10, 15, 30])],
            'missed_meal' => ['sometimes', 'boolean'],
            'water' => ['sometimes', 'boolean'],
            'water_times' => ['sometimes', 'array', 'max:8'],
            'water_times.*' => ['string', self::HM],
            'workout' => ['sometimes', 'boolean'],
            'workout_time' => ['sometimes', 'nullable', 'string', self::HM],
            'workout_lead' => ['sometimes', 'integer', Rule::in([0, 5, 10, 15, 30])],
            'workout_risk' => ['sometimes', 'boolean'],
            'weigh_in' => ['sometimes', 'boolean'],
            'weigh_day' => ['sometimes', 'integer', 'between:0,6'],
            'weigh_time' => ['sometimes', 'string', self::HM],
            'night_summary' => ['sometimes', 'boolean'],
            'weekly_summary' => ['sometimes', 'boolean'],
            'quiet_start' => ['sometimes', 'string', self::HM],
            'quiet_end' => ['sometimes', 'string', self::HM],
            'daily_limit' => ['sometimes', 'integer', 'between:1,12'],
            'timezone' => ['sometimes', 'timezone:all'],
        ]);
        if (isset($data['water_times'])) {
            $data['water_times'] = collect($data['water_times'])->unique()->sort()->values()->all();
        }
        $settings = NotificationSetting::for($request->user());
        $settings->update($data);

        return response()->json(['settings' => $settings->fresh()]);
    }

    /** Inscreve este aparelho (o mesmo endpoint atualiza as chaves) */
    public function subscribe(Request $request): JsonResponse
    {
        $data = $request->validate([
            'endpoint' => ['required', 'url', 'starts_with:https://', 'max:2000'],
            'keys.p256dh' => ['required', 'string', 'max:255'],
            'keys.auth' => ['required', 'string', 'max:255'],
            'timezone' => ['sometimes', 'timezone:all'],
        ]);
        $hash = hash('sha256', $data['endpoint']);
        $sub = PushSubscription::firstOrNew(['endpoint_hash' => $hash]);
        $sub->user_id = $request->user()->id; // o aparelho passa a ser de quem está logada
        $sub->fill([
            'endpoint' => $data['endpoint'],
            'endpoint_hash' => $hash,
            'p256dh' => $data['keys']['p256dh'],
            'auth' => $data['keys']['auth'],
            'user_agent' => mb_substr((string) $request->userAgent(), 0, 255),
        ])->save();

        if (isset($data['timezone'])) {
            NotificationSetting::for($request->user())->update(['timezone' => $data['timezone']]);
        }

        return response()->json(['ok' => true], 201);
    }

    /** Inscreve o app Android (token do Firebase); o mesmo token não duplica */
    public function subscribeNative(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string', 'max:4096'],
            'timezone' => ['sometimes', 'timezone:all'],
        ]);
        $hash = hash('sha256', $data['token']);
        $sub = PushSubscription::firstOrNew(['endpoint_hash' => $hash]);
        $sub->user_id = $request->user()->id;
        $sub->fill([
            'kind' => 'fcm',
            'endpoint' => $data['token'],
            'endpoint_hash' => $hash,
            'user_agent' => mb_substr((string) $request->userAgent(), 0, 255),
        ])->save();

        if (isset($data['timezone'])) {
            NotificationSetting::for($request->user())->update(['timezone' => $data['timezone']]);
        }

        return response()->json(['ok' => true], 201);
    }

    /** Remove este aparelho (desligar lembretes ou sair da conta) */
    public function unsubscribe(Request $request): JsonResponse
    {
        $endpoint = $request->validate(['endpoint' => ['required', 'string']])['endpoint'];
        PushSubscription::where('user_id', $request->user()->id)->where('endpoint_hash', hash('sha256', $endpoint))->delete();

        return response()->json(['ok' => true]);
    }

    public function test(Request $request, PushSender $sender): JsonResponse
    {
        $sent = $sender->send($request->user(), [
            'title' => 'Tudo certo! 🔔',
            'body' => 'Os lembretes vão chegar assim.',
            'url' => '/ajustes',
            'tag' => 'test',
        ]);

        return $sent > 0
            ? response()->json(['ok' => true, 'devices' => $sent])
            : response()->json(['message' => 'Nenhum aparelho recebeu. Ative os lembretes neste aparelho e tente de novo.'], 422);
    }

    /** "+250 ml" na notificação de água: link assinado (sem login), vale por 3 h */
    public function quickWater(Request $request): JsonResponse
    {
        $data = $request->validate([
            'user' => ['required', 'integer'],
            'date' => ['required', 'date_format:Y-m-d'],
            'ml' => ['required', 'integer', Rule::in([250, 500])],
        ]);
        $log = new WaterLog(['date' => $data['date'], 'ml' => $data['ml']]);
        $log->user_id = $data['user'];
        $log->save();

        return response()->json(['ok' => true], 201);
    }
}
