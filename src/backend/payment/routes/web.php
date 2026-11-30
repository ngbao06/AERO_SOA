<?php

use App\Http\Controllers\Api\V1\MetricsController;
use App\Http\Controllers\Api\V1\PaymentController;
use Illuminate\Support\Facades\Route;

Route::get('/', [PaymentController::class, 'rootStatus']);
Route::get('/up', [PaymentController::class, 'rootStatus']);
Route::get('/metrics', [MetricsController::class, 'index']);
