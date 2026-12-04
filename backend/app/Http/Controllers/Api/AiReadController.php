<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\NutritionLabelReader;
use App\Services\AiReader;
use App\Services\PlateReader;
use App\Services\WorkoutSheetReader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Leituras pela IA: tabela nutricional (preenche o cadastro), prato de comida (monta o prato) e treino recebido
 * por foto, PDF ou texto (monta a ficha). Nada é salvo: a pessoa confere antes. O que é enviado não fica guardado.
 */
class AiReadController extends Controller
{
    private const PHOTO = ['photo' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:5120']];

    private const MESSAGES = [
        'photo.required' => 'Tire ou escolha uma foto.',
        'photo.image' => 'Envie uma foto.',
        'photo.mimes' => 'Este formato de foto não é aceito. Tente tirar a foto pelo app.',
        'photo.max' => 'A foto é grande demais.',
    ];

    /** O app mostra os botões de foto? Quantas leituras restam hoje? */
    public function status(Request $request, AiReader $reader): JsonResponse
    {
        return response()->json(['available' => $reader->configured(), 'remaining' => $reader->remaining($request->user())]);
    }

    public function label(Request $request, NutritionLabelReader $reader): JsonResponse
    {
        $request->validate(self::PHOTO, self::MESSAGES);

        return response()->json(['label' => $reader->read($request->user(), AiReader::file($request->file('photo')))]);
    }

    public function plate(Request $request, PlateReader $reader): JsonResponse
    {
        $data = $request->validate([...self::PHOTO, 'note' => ['nullable', 'string', 'max:300']], self::MESSAGES);

        return response()->json(['items' => $reader->read($request->user(), AiReader::file($request->file('photo')), $data['note'] ?? null)]);
    }

    /** Treino recebido da academia ou do personal: até 4 fotos/PDFs e/ou texto colado */
    public function workout(Request $request, WorkoutSheetReader $reader): JsonResponse
    {
        $data = $request->validate([
            'text' => ['nullable', 'required_without:files', 'string', 'max:10000'],
            'files' => ['nullable', 'array', 'max:4'],
            'files.*' => ['file', 'mimes:jpeg,png,webp,pdf', 'max:5120'],
        ], [
            'text.required_without' => 'Cole o texto do treino ou envie uma foto.',
            'text.max' => 'O texto é grande demais. Envie em partes.',
            'files.max' => 'Envie até 4 fotos por vez.',
            'files.*.mimes' => 'Envie foto ou PDF.',
            'files.*.max' => 'Um dos arquivos é grande demais (máximo 5 MB).',
        ]);

        return response()->json($reader->read($request->user(), array_map(AiReader::file(...), $request->file('files') ?? []), $data['text'] ?? null));
    }
}
