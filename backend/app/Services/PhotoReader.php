<?php

namespace App\Services;

use Anthropic\Client;
use Anthropic\Core\Exceptions\APIConnectionException;
use Anthropic\Core\Exceptions\APIStatusException;
use Anthropic\Core\Exceptions\OverloadedException;
use Anthropic\Core\Exceptions\RateLimitException;
use App\Exceptions\PhotoReadException;
use App\Models\AiUsage;
use App\Models\User;
use GuzzleHttp\Client as Guzzle;
use Illuminate\Support\Facades\Log;

/**
 * Manda uma foto para o Claude e devolve os dados no formato pedido (JSON garantido pelo schema).
 * Cuida do que é comum à tabela nutricional e ao prato: limites do dia, uso de tokens e erros.
 * A foto não é guardada.
 */
class PhotoReader
{
    /** Segundos até desistir (a pessoa está esperando na tela) */
    private const TIMEOUT = 45;

    public function __construct(private ?Client $client = null) {}

    public function configured(): bool
    {
        return filled(config('services.anthropic.key'));
    }

    /** Leituras que a pessoa ainda pode fazer hoje */
    public function remaining(User $user): int
    {
        if (! $this->configured()) {
            return 0;
        }
        $today = AiUsage::where('created_at', '>=', today());
        if ((clone $today)->count() >= config('services.anthropic.daily_total')) {
            return 0;
        }

        return max(0, config('services.anthropic.daily_limit') - $today->where('user_id', $user->id)->count());
    }

    /**
     * @param  'label'|'plate'  $kind
     * @param  string  $system  parte fixa das instruções (fica em cache entre leituras próximas)
     * @param  array<string, mixed>  $schema
     * @param  'low'|'medium'|'high'  $effort
     * @return array<string, mixed>
     */
    public function read(User $user, string $kind, string $image, string $mediaType, string $system, string $ask, array $schema, string $effort = 'low'): array
    {
        if (! $this->configured()) {
            throw new PhotoReadException('A leitura por foto ainda não está disponível.', 503);
        }
        if ($this->remaining($user) === 0) {
            throw new PhotoReadException('Você chegou ao limite de fotos de hoje. Amanhã tem mais; por enquanto, use a busca.', 429);
        }

        $model = config('services.anthropic.model');
        try {
            $message = $this->client()->messages->create(
                model: $model,
                maxTokens: 8000,
                system: [['type' => 'text', 'text' => $system, 'cacheControl' => ['type' => 'ephemeral']]],
                messages: [[
                    'role' => 'user',
                    'content' => [
                        ['type' => 'image', 'source' => ['type' => 'base64', 'mediaType' => $mediaType, 'data' => base64_encode($image)]],
                        ['type' => 'text', 'text' => $ask],
                    ],
                ]],
                outputConfig: ['effort' => $effort, 'format' => ['type' => 'json_schema', 'schema' => $schema]],
            );
        } catch (RateLimitException|OverloadedException|APIConnectionException $e) {
            Log::warning('Leitura de foto: IA indisponível', ['kind' => $kind, 'error' => $e::class]);
            throw new PhotoReadException('A leitura está demorando mais que o normal. Tente de novo em instantes.', 503);
        } catch (APIStatusException $e) {
            // Chave, crédito ou pedido inválido: problema nosso, não da foto
            Log::error('Leitura de foto: erro da API', ['kind' => $kind, 'type' => $e->getType(), 'error' => mb_substr($e->getMessage(), 0, 500)]);
            throw new PhotoReadException('A leitura por foto está fora do ar agora. Use a busca por enquanto.', 503);
        }

        AiUsage::create([
            'user_id' => $user->id,
            'kind' => $kind,
            'model' => $model,
            'input_tokens' => $message->usage->inputTokens + ($message->usage->cacheCreationInputTokens ?? 0),
            'cached_tokens' => $message->usage->cacheReadInputTokens ?? 0,
            'output_tokens' => $message->usage->outputTokens,
        ]);

        if ($message->stopReason === 'refusal') {
            throw new PhotoReadException('Não foi possível ler esta foto. Tente outra.');
        }
        foreach ($message->content as $block) {
            if ($block->type === 'text' && is_array($data = json_decode($block->text, true))) {
                return $data;
            }
        }
        Log::warning('Leitura de foto: resposta sem dados', ['kind' => $kind, 'stop' => $message->stopReason]);
        throw new PhotoReadException('A leitura não terminou. Tente de novo.', 502);
    }

    private function client(): Client
    {
        return $this->client ??= new Client(
            apiKey: config('services.anthropic.key'),
            requestOptions: ['maxRetries' => 1, 'transporter' => new Guzzle(['timeout' => self::TIMEOUT, 'connect_timeout' => 10])],
        );
    }
}
