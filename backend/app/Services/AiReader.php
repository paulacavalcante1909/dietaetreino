<?php

namespace App\Services;

use Anthropic\Client;
use Anthropic\Core\Exceptions\APIConnectionException;
use Anthropic\Core\Exceptions\APIStatusException;
use Anthropic\Core\Exceptions\OverloadedException;
use Anthropic\Core\Exceptions\RateLimitException;
use App\Exceptions\AiReadException;
use App\Models\AiUsage;
use App\Models\User;
use GuzzleHttp\Client as Guzzle;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;

/**
 * Manda fotos, PDF ou texto para o Claude e devolve os dados no formato pedido (JSON garantido pelo schema).
 * Cuida do que é comum a todas as leituras (tabela nutricional, prato, treino): limites do dia, uso de tokens e erros.
 * Nada do que é enviado fica guardado.
 */
class AiReader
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
     * @param  'label'|'plate'|'workout'  $kind
     * @param  list<array<string, mixed>>  $files  fotos e PDFs (ver file())
     * @param  string  $system  parte fixa das instruções (fica em cache entre leituras próximas)
     * @param  array<string, mixed>  $schema
     * @param  'low'|'medium'|'high'  $effort
     * @return array<string, mixed>
     */
    public function read(User $user, string $kind, array $files, string $system, string $ask, array $schema, string $effort = 'low'): array
    {
        if (! $this->configured()) {
            throw new AiReadException('A leitura por IA ainda não está disponível.', 503);
        }
        if ($this->remaining($user) === 0) {
            throw new AiReadException('Você chegou ao limite de leituras por IA de hoje. Amanhã tem mais.', 429);
        }

        $model = config('services.anthropic.model');
        try {
            $message = $this->client()->messages->create(
                model: $model,
                maxTokens: 16000,
                system: [['type' => 'text', 'text' => $system, 'cacheControl' => ['type' => 'ephemeral']]],
                messages: [[
                    'role' => 'user',
                    'content' => [...$files, ['type' => 'text', 'text' => $ask]],
                ]],
                outputConfig: ['effort' => $effort, 'format' => ['type' => 'json_schema', 'schema' => $schema]],
            );
        } catch (RateLimitException|OverloadedException|APIConnectionException $e) {
            Log::warning('Leitura por IA: IA indisponível', ['kind' => $kind, 'error' => $e::class]);
            throw new AiReadException('A leitura está demorando mais que o normal. Tente de novo em instantes.', 503);
        } catch (APIStatusException $e) {
            // Chave, crédito ou pedido inválido: problema nosso, não da foto
            Log::error('Leitura por IA: erro da API', ['kind' => $kind, 'type' => $e->getType(), 'error' => mb_substr($e->getMessage(), 0, 500)]);
            throw new AiReadException('A leitura por IA está fora do ar agora. Por enquanto, preencha à mão.', 503);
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
            throw new AiReadException('Não foi possível ler este conteúdo. Tente outro.');
        }
        foreach ($message->content as $block) {
            if ($block->type === 'text' && is_array($data = json_decode($block->text, true))) {
                return $data;
            }
        }
        Log::warning('Leitura por IA: resposta sem dados', ['kind' => $kind, 'stop' => $message->stopReason]);
        throw new AiReadException('A leitura não terminou. Tente de novo.', 502);
    }

    /**
     * Foto ou PDF enviado pela pessoa, no formato do Claude
     *
     * @return array<string, mixed>
     */
    public static function file(UploadedFile $file): array
    {
        $type = $file->getMimeType() ?? 'image/jpeg';

        return ['type' => $type === 'application/pdf' ? 'document' : 'image', 'source' => ['type' => 'base64', 'mediaType' => $type, 'data' => base64_encode($file->getContent())]];
    }

    private function client(): Client
    {
        return $this->client ??= new Client(
            apiKey: config('services.anthropic.key'),
            requestOptions: ['maxRetries' => 1, 'transporter' => new Guzzle(['timeout' => self::TIMEOUT, 'connect_timeout' => 10])],
        );
    }
}
