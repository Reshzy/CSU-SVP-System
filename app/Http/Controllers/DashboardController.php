<?php

namespace App\Http\Controllers;

use App\Actions\Ceo\ApprovePurchaseRequest;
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
            'earmarkQueue' => $request->user()?->hasRole('Budget Office') ? $this->queueSummary(EarmarkPolicy::REVIEW_STATUS) : null,
            'ceoQueue' => $request->user()?->hasRole('Executive Officer') ? $this->queueSummary(ApprovePurchaseRequest::REVIEW_STATUS) : null,
        ]);
    }

    /**
     * How many active requests wait in a status, and how long the oldest has waited.
     *
     * @return array{pending: int, oldest_days: int|null}
     */
    private function queueSummary(string $status): array
    {
        $pending = PurchaseRequest::query()
            ->where('status', $status)
            ->where('is_archived', false);

        $oldest = (clone $pending)->min('status_updated_at');

        return [
            'pending' => $pending->count(),
            'oldest_days' => $oldest === null ? null : (int) now()->parse($oldest)->diffInDays(now()),
        ];
    }
}
