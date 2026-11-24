<?php

namespace App\Http\Controllers\Budget;

use App\Actions\Earmark\ApproveEarmark;
use App\Actions\Earmark\DeferEarmark;
use App\Actions\Earmark\SaveEarmarkDraft;
use App\Concerns\FlashesToasts;
use App\Http\Controllers\Controller;
use App\Http\Requests\Budget\ApproveEarmarkRequest;
use App\Http\Requests\Budget\DeferEarmarkRequest;
use App\Http\Requests\Budget\SaveEarmarkDraftRequest;
use App\Http\Resources\Budget\EarmarkWorkspaceResource;
use App\Models\PurchaseRequest;
use App\Policies\EarmarkPolicy;
use App\Support\Earmark\EarmarkStateConflict;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class EarmarkReviewController extends Controller
{
    use FlashesToasts;

    public function edit(Request $request, PurchaseRequest $purchaseRequest, EarmarkPolicy $policy): Response
    {
        abort_unless($policy->review($request->user(), $purchaseRequest), 403);

        $workspace = new EarmarkWorkspaceResource($purchaseRequest, 'review', $request->user());

        return Inertia::render('budget/purchase-requests/workspace', [
            ...$workspace->resolve($request),
            ...$workspace->deferredProps(),
        ]);
    }

    public function update(ApproveEarmarkRequest $request, PurchaseRequest $purchaseRequest, ApproveEarmark $approveEarmark): RedirectResponse
    {
        try {
            $approved = $approveEarmark->handle($purchaseRequest, $request->user(), $request->validated());
        } catch (EarmarkStateConflict $conflict) {
            return $this->conflict($conflict);
        }

        $this->toast("{$approved->earmark_id} approved and sent to the CEO.");

        return redirect()->route('budget.purchase-requests.index');
    }

    public function reject(DeferEarmarkRequest $request, PurchaseRequest $purchaseRequest, DeferEarmark $deferEarmark): RedirectResponse
    {
        try {
            $deferred = $deferEarmark->handle(
                $purchaseRequest,
                $request->user(),
                $request->validated('rejection_reason'),
                $request->validated('remarks'),
            );
        } catch (EarmarkStateConflict $conflict) {
            return $this->conflict($conflict);
        }

        $this->toast("{$deferred->pr_number} deferred. The requester was notified.");

        return redirect()->route('budget.purchase-requests.index');
    }

    public function draft(SaveEarmarkDraftRequest $request, PurchaseRequest $purchaseRequest, SaveEarmarkDraft $saveEarmarkDraft): RedirectResponse
    {
        try {
            $saveEarmarkDraft->handle($purchaseRequest, $request->user(), $request->validated());
        } catch (EarmarkStateConflict $conflict) {
            return $this->conflict($conflict);
        }

        return back();
    }

    private function conflict(EarmarkStateConflict $conflict): RedirectResponse
    {
        $this->toast($conflict->getMessage(), 'error');

        return redirect()->route('budget.purchase-requests.index');
    }
}
