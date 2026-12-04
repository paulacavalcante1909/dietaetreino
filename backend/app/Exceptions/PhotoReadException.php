<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/** A foto não pôde ser lida; a mensagem é para a pessoa. */
class PhotoReadException extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 422)
    {
        parent::__construct($message);
    }

    public function report(): bool
    {
        return true; // já registrada onde aconteceu, quando é problema nosso
    }

    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], $this->status);
    }
}
