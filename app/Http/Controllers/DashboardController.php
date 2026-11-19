<?php

namespace App\Http\Controllers;

use App\Models\PurchaseRequest;
use App\Policies\EarmarkPolicy;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        return Inertia::render('dashboard', [
            'earmarkQueue' => $request->user()?->hasRole('Budget Office') ? $this->earmarkQueue() : null,
        ]);
    }

    /**
     * @return array{pending: int, oldest_days: int|null}
     */
    private function earmarkQueue(): array
    {
        $pending = PurchaseRequest::query()
            ->where('status', EarmarkPolicy::REVIEW_STATUS)
            ->where('is_archived', false);

        $oldest = (clone $pending)->min('status_updated_at');

        return [
            'pending' => $pending->count(),
            'oldest_days' => $oldest === null ? null : (int) now()->parse($oldest)->diffInDays(now()),
        ];
    }
}
