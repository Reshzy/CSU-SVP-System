<?php

namespace App\Http\Controllers\Budget;

use App\Concerns\FlashesToasts;
use App\Http\Controllers\Controller;
use App\Http\Requests\Budget\SaveEarmarkDraftRequest;
use App\Models\PurchaseRequest;
use App\Policies\EarmarkPolicy;
use App\Services\EarmarkDocument\EarmarkCellMap;
use App\Services\EarmarkDocument\EarmarkExportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Earmark documents. None of these actions write to the database.
 */
class EarmarkDocumentController extends Controller
{
    use FlashesToasts;

    private const TEMPLATE_MISSING = 'The earmark template is missing on the server. Contact the system administrator.';

    /**
     * The approved earmark. Requests in review have no number yet and use the draft export.
     */
    public function export(Request $request, PurchaseRequest $purchaseRequest, EarmarkPolicy $policy, EarmarkExportService $exportService): BinaryFileResponse|RedirectResponse
    {
        abort_unless($policy->export($request->user(), $purchaseRequest), 404);

        return $this->download(fn () => $exportService->download($purchaseRequest));
    }

    /**
     * Cell values for the posted (unsaved) form values.
     */
    public function preview(SaveEarmarkDraftRequest $request, PurchaseRequest $purchaseRequest, EarmarkPolicy $policy): JsonResponse
    {
        $user = $request->user();

        abort_unless($policy->review($user, $purchaseRequest) || $policy->viewAmendment($user, $purchaseRequest), 403);

        return response()->json(EarmarkCellMap::build(
            $purchaseRequest,
            $request->validated(),
            draft: blank($purchaseRequest->earmark_id),
        ));
    }

    /**
     * A watermarked .xlsx of the posted form values; no earmark number is assigned.
     */
    public function draftExport(SaveEarmarkDraftRequest $request, PurchaseRequest $purchaseRequest, EarmarkPolicy $policy, EarmarkExportService $exportService): BinaryFileResponse|RedirectResponse
    {
        abort_unless($policy->review($request->user(), $purchaseRequest), 403);

        return $this->download(fn () => $exportService->download($purchaseRequest, $request->validated(), draft: true));
    }

    /**
     * @param  callable(): BinaryFileResponse  $download
     */
    private function download(callable $download): BinaryFileResponse|RedirectResponse
    {
        try {
            return $download();
        } catch (RuntimeException $exception) {
            report($exception);
            $this->toast(self::TEMPLATE_MISSING, 'error');

            return back()->withErrors(['export' => self::TEMPLATE_MISSING]);
        }
    }
}
