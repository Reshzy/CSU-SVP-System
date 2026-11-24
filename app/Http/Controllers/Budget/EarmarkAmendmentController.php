<?php

namespace App\Http\Controllers\Budget;

use App\Actions\Earmark\AmendEarmark;
use App\Concerns\FlashesToasts;
use App\Http\Controllers\Controller;
use App\Http\Requests\Budget\AmendEarmarkRequest;
use App\Http\Resources\Budget\EarmarkWorkspaceResource;
use App\Models\PurchaseRequest;
use App\Policies\EarmarkPolicy;
use App\Support\Earmark\AmendmentHistory;
use App\Support\Earmark\EarmarkStateConflict;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class EarmarkAmendmentController extends Controller
{
    use FlashesToasts;

    public function show(Request $request, PurchaseRequest $purchaseRequest, EarmarkPolicy $policy): Response
    {
        abort_if(blank($purchaseRequest->earmark_id), 404);
        abort_unless($policy->viewAmendment($request->user(), $purchaseRequest), 403);

        $workspace = new EarmarkWorkspaceResource($purchaseRequest, 'amend', $request->user());

        return Inertia::render('budget/purchase-requests/workspace', [
            ...$workspace->resolve($request),
            ...$workspace->deferredProps(),
            'amendments' => fn () => AmendmentHistory::paginate($purchaseRequest),
        ]);
    }

    public function update(AmendEarmarkRequest $request, PurchaseRequest $purchaseRequest, AmendEarmark $amendEarmark): RedirectResponse
    {
        try {
            $changed = $amendEarmark->handle($purchaseRequest, $request->user(), $request->validated());
        } catch (EarmarkStateConflict $conflict) {
            $this->toast($conflict->getMessage(), 'error');

            return back();
        }

        if ($changed === []) {
            $this->toast('No changes detected.', 'info');

            return back();
        }

        $this->toast('Earmark amended successfully. '.count($changed).' field(s) updated.');

        return back();
    }
}
