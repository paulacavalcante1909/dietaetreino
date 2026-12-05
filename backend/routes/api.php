<?php

use App\Http\Controllers\Api\AiReadController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CheckinController;
use App\Http\Controllers\Api\DayController;
use App\Http\Controllers\Api\EntryController;
use App\Http\Controllers\Api\ExerciseController;
use App\Http\Controllers\Api\FastingController;
use App\Http\Controllers\Api\FoodController;
use App\Http\Controllers\Api\GoalController;
use App\Http\Controllers\Api\GroupController;
use App\Http\Controllers\Api\MealController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\RecipeController;
use App\Http\Controllers\Api\ReviewController;
use App\Http\Controllers\Api\StatsController;
use App\Http\Controllers\Api\StoryController;
use App\Http\Controllers\Api\TrendController;
use App\Http\Controllers\Api\WaterController;
use App\Http\Controllers\Api\WeightController;
use App\Http\Controllers\Api\WeightGoalController;
use App\Http\Controllers\Api\WorkoutController;
use App\Http\Controllers\Api\WorkoutSessionController;
use App\Http\Controllers\Api\WorkoutTemplateController;
use Illuminate\Support\Facades\Route;

Route::middleware('throttle:10,1')->group(function () {
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/login', [AuthController::class, 'login']);
    Route::post('/auth/forgot', [PasswordResetController::class, 'forgot']);
    Route::post('/auth/reset', [PasswordResetController::class, 'reset']);
});

// Foto do check-in: acesso só por link temporário assinado (a tag <img> não envia o token)
Route::get('/checkins/{checkin}/photo', [CheckinController::class, 'photo'])
    ->middleware('signed:relative')->name('checkins.photo');

// "+250 ml" direto da notificação de água: link assinado criado pelo servidor (sem login)
Route::post('/water/quick', [NotificationController::class, 'quickWater'])
    ->middleware(['signed:relative', 'throttle:30,1'])->name('water.quick');

// Foto de perfil: também por link assinado
Route::get('/users/{user}/avatar', [AuthController::class, 'avatar'])
    ->middleware('signed:relative')->name('users.avatar');

Route::middleware('auth:sanctum')->group(function () {
    // Conta
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::put('/me', [AuthController::class, 'updateProfile']);
    Route::put('/me/password', [AuthController::class, 'updatePassword']);
    Route::put('/me/preferences', [AuthController::class, 'updatePreferences']);
    Route::get('/trend', [TrendController::class, 'show']);
    Route::get('/review', [ReviewController::class, 'show']);
    Route::post('/insights/{type}/dismiss', [ReviewController::class, 'dismiss']);
    Route::post('/real-expenditure', [ReviewController::class, 'applyExpenditure']);
    Route::put('/real-expenditure', [ReviewController::class, 'setExpenditure']);
    Route::put('/me/body', [AuthController::class, 'updateBody']);
    Route::get('/me/energy', [AuthController::class, 'energy']);
    Route::post('/me/avatar', [AuthController::class, 'updateAvatar'])->middleware('throttle:20,1');
    Route::delete('/me/avatar', [AuthController::class, 'deleteAvatar']);
    Route::delete('/me', [AuthController::class, 'destroy']);

    // Metas
    Route::get('/goals', [GoalController::class, 'show']);
    Route::post('/goals', [GoalController::class, 'store']);

    // Painel do dia
    Route::get('/day/{date}', [DayController::class, 'show']);

    // Estatísticas
    Route::get('/calendar', [StatsController::class, 'calendar']);
    Route::get('/stats/week', [StatsController::class, 'week']);
    Route::get('/stats/workouts', [StatsController::class, 'workouts']);
    Route::get('/stats/loads', [StatsController::class, 'loads']);
    Route::get('/stats/training', [StatsController::class, 'training']);
    Route::get('/stats/foods', [StatsController::class, 'foods']);

    // Refeições
    Route::get('/meals', [MealController::class, 'index']);
    Route::post('/meals', [MealController::class, 'store']);
    Route::put('/meals/order', [MealController::class, 'reorder']);
    Route::put('/meals/{meal}', [MealController::class, 'update']);
    Route::get('/meals/{meal}/suggestions', [MealController::class, 'suggestions']);
    Route::delete('/meals/{meal}', [MealController::class, 'destroy']);

    // Alimentos
    Route::get('/foods/search', [FoodController::class, 'search']);
    Route::get('/foods/search-off', [FoodController::class, 'searchOff'])->middleware('throttle:20,1');
    Route::get('/foods/barcode/{ean}', [FoodController::class, 'barcode'])->middleware('throttle:60,1');
    Route::get('/foods/recent', [FoodController::class, 'recent']);
    Route::get('/foods/common', [FoodController::class, 'common']);
    Route::get('/foods/favorites', [FoodController::class, 'favorites']);
    Route::get('/foods/mine', [FoodController::class, 'mine']);
    Route::get('/ai', [AiReadController::class, 'status']);
    Route::post('/foods/label', [AiReadController::class, 'label'])->middleware('throttle:10,1');
    Route::post('/foods/plate', [AiReadController::class, 'plate'])->middleware('throttle:10,1');
    Route::post('/foods', [FoodController::class, 'store']);
    Route::get('/foods/{food}', [FoodController::class, 'show']);
    Route::put('/foods/{food}', [FoodController::class, 'update']);
    Route::delete('/foods/{food}', [FoodController::class, 'destroy']);
    Route::post('/foods/{food}/favorite', [FoodController::class, 'favorite']);
    Route::delete('/foods/{food}/favorite', [FoodController::class, 'unfavorite']);

    // Receitas
    Route::get('/recipes', [RecipeController::class, 'index']);
    Route::post('/recipes', [RecipeController::class, 'store']);
    Route::get('/recipes/{recipe}', [RecipeController::class, 'show']);
    Route::put('/recipes/{recipe}', [RecipeController::class, 'update']);
    Route::delete('/recipes/{recipe}', [RecipeController::class, 'destroy']);
    Route::post('/recipes/{recipe}/duplicate', [RecipeController::class, 'duplicate']);

    // Diário
    Route::post('/entries', [EntryController::class, 'store']);
    Route::post('/entries/copy', [EntryController::class, 'copy']);
    Route::put('/entries/{entry}', [EntryController::class, 'update']);
    Route::delete('/entries/{entry}', [EntryController::class, 'destroy']);

    // Treino
    Route::get('/exercises', [ExerciseController::class, 'index']);
    Route::post('/exercises', [ExerciseController::class, 'store']);
    Route::delete('/exercises/{exercise}', [ExerciseController::class, 'destroy']);
    Route::post('/exercises/{exercise}/favorite', [ExerciseController::class, 'favorite']);
    Route::delete('/exercises/{exercise}/favorite', [ExerciseController::class, 'unfavorite']);
    Route::get('/workout-templates', [WorkoutTemplateController::class, 'index']);
    Route::post('/workout-templates/{slug}/copy', [WorkoutTemplateController::class, 'copy']);
    Route::get('/workouts', [WorkoutController::class, 'index']);
    Route::post('/workouts', [WorkoutController::class, 'store']);
    Route::post('/workouts/read', [AiReadController::class, 'workout'])->middleware('throttle:10,1');
    Route::post('/workouts/import', [WorkoutController::class, 'import']);
    Route::put('/workouts/order', [WorkoutController::class, 'reorder']);
    Route::get('/workouts/{workout}', [WorkoutController::class, 'show']);
    Route::put('/workouts/{workout}', [WorkoutController::class, 'update']);
    Route::delete('/workouts/{workout}', [WorkoutController::class, 'destroy']);
    Route::post('/workouts/{workout}/duplicate', [WorkoutController::class, 'duplicate']);
    Route::post('/workout-sessions', [WorkoutSessionController::class, 'store']);
    Route::get('/workout-sessions/recent', [WorkoutSessionController::class, 'recent']);
    Route::post('/workout-sessions/{session}/repeat', [WorkoutSessionController::class, 'repeat']);
    Route::get('/workout-sessions/{session}', [WorkoutSessionController::class, 'show']);
    Route::put('/workout-sessions/{session}', [WorkoutSessionController::class, 'update']);
    Route::delete('/workout-sessions/{session}', [WorkoutSessionController::class, 'destroy']);
    Route::get('/checkins', [CheckinController::class, 'index']);
    Route::post('/checkins', [CheckinController::class, 'store'])->middleware('throttle:20,1');
    Route::delete('/checkins/{checkin}', [CheckinController::class, 'destroy']);

    // Peso corporal
    Route::get('/weight-goal', [WeightGoalController::class, 'show']);
    Route::post('/weight-goal/preview', [WeightGoalController::class, 'preview']);
    Route::post('/weight-goal', [WeightGoalController::class, 'store']);
    Route::delete('/weight-goal', [WeightGoalController::class, 'destroy']);
    Route::post('/weight-goal/apply-calories', [WeightGoalController::class, 'applyCalories']);
    Route::get('/weights', [WeightController::class, 'index']);
    Route::post('/weights', [WeightController::class, 'store']);
    Route::put('/weights/{weight}', [WeightController::class, 'update']);
    Route::delete('/weights/{weight}', [WeightController::class, 'destroy']);

    // Água
    Route::post('/water', [WaterController::class, 'store']);
    Route::get('/stories', [StoryController::class, 'index']);
    Route::post('/stories/{session}/view', [StoryController::class, 'view']);
    Route::get('/stories/{session}/viewers', [StoryController::class, 'viewers']);
    Route::post('/stories/{session}/reactions', [StoryController::class, 'react']);
    Route::get('/groups', [GroupController::class, 'index']);
    Route::post('/groups', [GroupController::class, 'store']);
    Route::post('/groups/join', [GroupController::class, 'join'])->middleware('throttle:20,1');
    Route::post('/groups/share', [GroupController::class, 'share']);
    Route::get('/groups/postable', [GroupController::class, 'postable']);
    Route::get('/groups/invite/{code}', [GroupController::class, 'preview'])->middleware('throttle:30,1');
    Route::get('/groups/{group}', [GroupController::class, 'show']);
    Route::put('/groups/{group}', [GroupController::class, 'update']);
    Route::delete('/groups/{group}', [GroupController::class, 'destroy']);
    Route::post('/groups/{group}/leave', [GroupController::class, 'leave']);
    Route::delete('/groups/{group}/members/{user}', [GroupController::class, 'removeMember']);
    Route::get('/groups/{group}/posts', [GroupController::class, 'posts']);
    Route::get('/groups/{group}/reports', [GroupController::class, 'reports']);
    Route::post('/groups/{group}/reports/{report}/dismiss', [GroupController::class, 'dismissReport']);
    Route::delete('/group-posts/{post}', [GroupController::class, 'deletePost']);
    Route::post('/group-posts/{post}/reactions', [GroupController::class, 'react']);
    Route::get('/group-posts/{post}/comments', [GroupController::class, 'comments']);
    Route::post('/group-posts/{post}/comments', [GroupController::class, 'comment'])->middleware('throttle:30,1');
    Route::delete('/group-comments/{comment}', [GroupController::class, 'deleteComment']);
    Route::post('/group-reports', [GroupController::class, 'report'])->middleware('throttle:10,1');
    Route::get('/workout-sessions/{session}/groups', [GroupController::class, 'sharedIn']);
    Route::get('/fasting', [FastingController::class, 'show']);
    Route::put('/fasting', [FastingController::class, 'update']);
    Route::post('/fasting/markers', [FastingController::class, 'mark']);
    Route::delete('/fasting/markers/{marker}', [FastingController::class, 'unmark']);
    Route::get('/notifications/settings', [NotificationController::class, 'show']);
    Route::put('/notifications/settings', [NotificationController::class, 'update']);
    Route::post('/notifications/test', [NotificationController::class, 'test'])->middleware('throttle:6,1');
    Route::post('/push/subscriptions', [NotificationController::class, 'subscribe']);
    Route::post('/push/native', [NotificationController::class, 'subscribeNative']);
    Route::delete('/push/subscriptions', [NotificationController::class, 'unsubscribe']);
    Route::delete('/water/{water}', [WaterController::class, 'destroy']);
});
