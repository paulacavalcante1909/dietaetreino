<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\NutritionLabelReader;
use App\Services\PhotoReader;
use App\Services\PlateReader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Leitura de fotos pela IA: tabela nutricional (preenche o cadastro) e prato de comida (monta o prato).
 * Nada é salvo: a pessoa confere antes. A foto não é guardada.
 */
class PhotoReadController extends Controller
{
    private const PHOTO = ['photo' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:5120']];

    private const MESSAGES = [
        'photo.required' => 'Tire ou escolha uma foto.',
        'photo.image' => 'Envie uma foto.',
        'photo.mimes' => 'Este formato de foto não é aceito. Tente tirar a foto pelo app.',
        'photo.max' => 'A foto é grande demais.',
    ];

    /** O app mostra os botões de foto? Quantas leituras restam hoje? */
    public function status(Request $request, PhotoReader $reader): JsonResponse
    {
        return response()->json(['available' => $reader->configured(), 'remaining' => $reader->remaining($request->user())]);
    }

    public function label(Request $request, NutritionLabelReader $reader): JsonResponse
    {
        $request->validate(self::PHOTO, self::MESSAGES);
        $photo = $request->file('photo');

        return response()->json(['label' => $reader->read($request->user(), $photo->getContent(), $photo->getMimeType() ?? 'image/jpeg')]);
    }

    public function plate(Request $request, PlateReader $reader): JsonResponse
    {
        $data = $request->validate([...self::PHOTO, 'note' => ['nullable', 'string', 'max:300']], self::MESSAGES);
        $photo = $request->file('photo');

        return response()->json(['items' => $reader->read($request->user(), $photo->getContent(), $photo->getMimeType() ?? 'image/jpeg', $data['note'] ?? null)]);
    }
}
