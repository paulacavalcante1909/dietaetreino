<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\TrendSummary;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** "Seu rumo" da tela inicial: ritmo do peso, meta e balanço da semana, conforme o objetivo. */
class TrendController extends Controller
{
    public function show(Request $request, TrendSummary $trend): JsonResponse
    {
        return response()->json($trend->for($request->user()));
    }
}
