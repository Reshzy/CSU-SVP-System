# Budget Officer — Earmark Review (module specification)

| | |
|---|---|
| **Module** | Budget Office → Earmark Review (queue, review/approve, defer, export, amend) |
| **Primary user** | Budget Officer (Spatie role `Budget Office`) |
| **Target stack** | Laravel 13 · Inertia.js · React 19 · TypeScript · Tailwind CSS · shadcn/ui (see [`docs/rebuild/17-toolchain.md`](../../rebuild/17-toolchain.md)) |
| **Incumbent stack** | Laravel 12 · Blade · Alpine.js · Tailwind 3 |
| **Status** | Specification — not implemented |
| **Related specs** | [`03-workflow`](../../rebuild/03-workflow.md) · [`06-budget-and-earmark`](../../rebuild/06-budget-and-earmark.md) · [`10-exports-and-documents`](../../rebuild/10-exports-and-documents.md) · [`13-notifications-and-audit`](../../rebuild/13-notifications-and-audit.md) · [`14-routes-and-permissions`](../../rebuild/14-routes-and-permissions.md) · [`15-known-gaps`](../../rebuild/15-known-gaps.md) |

This file is the single source of truth for building the Earmark Review module in the rebuild. It records what the current system does, what is wrong with it, what the new screens should be, and how to build them. Where this file and `06-budget-and-earmark.md` disagree, this file is more detailed. `06` still owns department budgets.

---

## 0. How to read this document

Every requirement carries one tag. **Do not treat a proposal as existing behaviour.**

| Tag | Meaning | May an implementer ship it without asking? |
|---|---|---|
| `[EXISTING]` | Behaviour in the current code, verified against the cited file and line | Yes. Required for parity |
| `[UX]` | Presentation or interaction change. Same data, same server rules | Yes |
| `[NEW]` | New capability that does not change existing business rules (e.g. a read-only budget panel) | Yes, once the module owner accepts this spec |
| `[LOGIC-CHANGE]` | Changes a stored value, a validation rule, a status rule or a document | **No.** Needs explicit approval. Listed in §10.2 with an ID (`LC-n`) |
| `[UNVERIFIED]` | Assumption or open question the code cannot answer | **No.** Ask the module owner. Listed in §10.3 (`Q-n`) |

Source references use `path:line` from the incumbent repository at the time of writing.

### Contents

1. [Scope and role context](#1-scope-and-role-context)
2. [Current end-to-end workflow](#2-current-end-to-end-workflow)
3. [Data model](#3-data-model)
4. [Functional requirements (existing)](#4-functional-requirements-existing)
5. [Permissions and authorization](#5-permissions-and-authorization)
6. [Earmark document generation](#6-earmark-document-generation)
7. [UX evaluation of the current interface](#7-ux-evaluation-of-the-current-interface)
8. [Redesigned experience](#8-redesigned-experience)
9. [Technical implementation](#9-technical-implementation)
10. [Existing vs proposed](#10-existing-vs-proposed)
11. [Appendix — source index](#11-appendix--source-index)

---

## 1. Scope and role context

### 1.1 What an earmark is in this system

An **earmark** is the Budget Office's certification that funds are set aside for one Purchase Request (PR). In this system it is **not** a separate table. It is a set of columns on `purchase_requests` plus a printed Excel document (`EarmarkTemplate.xlsx`, form no. **F-BUD-72301**). The earmark is identified by `earmark_id` in the format `EM-MMYY-####`.

The Budget Officer's job at this step is to:

1. Check the PR (requester, department, purpose, items, estimated cost).
2. Choose the fund (fund cluster plus optional fund details).
3. Break the amount down by **Object of Expenditure** (account code, description, amount).
4. Fill the earmark header fields (legal basis, programs/projects/activities, responsibility center, validity end date, optional PR title).
5. Set the approved budget total, procurement type and remarks.
6. Either **approve and forward to the CEO** or **defer** (reject) the PR.
7. Print or export the earmark document, before or after approval.
8. Later, **amend** the earmark without moving the PR in the workflow.

### 1.2 In scope

| Area | Incumbent route name |
|---|---|
| Earmark queue (pending and earmarked) | `budget.purchase-requests.index` |
| Review workspace | `budget.purchase-requests.edit` |
| Approve and forward to CEO | `budget.purchase-requests.update` |
| Defer (reject) | `budget.purchase-requests.reject` |
| Export earmark (.xlsx) | `budget.purchase-requests.export-earmark` |
| Amend workspace and save amendment | `budget.purchase-requests.amend`, `budget.purchase-requests.amend-earmark` |
| Budget Office dashboard card (pending count) | part of `dashboard` |

### 1.3 Out of scope

- Department budget allocation CRUD (`/budget/departments`, `BudgetManagementController`). Spec: `06-budget-and-earmark.md`. This module **reads** department budgets only.
- CEO approval screens. This module only creates the pending CEO step.
- Budget reservation, utilization and release rules (observer). This module must not change them.

### 1.4 Position in the PR workflow

| | Status | Who |
|---|---|---|
| Entry | `budget_office_review` | Supply Officer action `activate` (`SupplyPurchaseRequestController.php:140-146`) |
| Exit — approve | `ceo_approval` | Budget Officer |
| Exit — defer | `rejected` (shown as **Deferred**) | Budget Officer |
| Amend | any status **except** `budget_office_review`, while `earmark_id` is set | Budget Officer |

Fields the requester leaves empty for the Budget Office to fill (`PurchaseRequestController.php:113-117`): `date_needed`, `funding_source`, `procurement_type`.

---

## 2. Current end-to-end workflow

### 2.1 Status view

```mermaid
stateDiagram-v2
    [*] --> supply_office_review: Requester submits PR
    supply_office_review --> budget_office_review: Supply activate (pending budget_office_earmarking)
    budget_office_review --> budget_office_review: Export earmark preview (mints earmark_id if empty)
    budget_office_review --> ceo_approval: Budget approve (earmark_id + fields saved, pending ceo_initial_approval)
    budget_office_review --> rejected: Budget defer (reason of 10+ chars)
    ceo_approval --> bac_evaluation: CEO approves
    ceo_approval --> rejected: CEO rejects
    note right of ceo_approval
        From here on, while earmark_id is set,
        Budget may "Amend" earmark fields
        with no status change.
    end note
```

### 2.2 Sequence — approve

```mermaid
sequenceDiagram
    actor BO as Budget Officer
    participant UI as Review page (Blade)
    participant C as BudgetEarmarkController@update
    participant DB as Database
    participant O as PurchaseRequestObserver
    participant WR as WorkflowRouter
    participant M as Mail queue

    BO->>UI: Fill form, click "Approve & Forward to CEO"
    UI->>UI: JS: block submit if remarks blank (alert)
    UI->>C: PUT budget.purchase-requests.update
    C->>C: BudgetEarmarkRequest rules + trim(remarks) check
    C->>DB: WorkflowApproval updateOrCreate(budget_office_earmarking → approved)
    C->>DB: earmark_id = generateNextEarmarkId() if empty
    C->>DB: save PR (estimated_total, dates, fund, earmark fields, OOE, notes, status=ceo_approval)
    DB-->>O: updated event
    O->>DB: activity status_changed (+ notes_added)
    C->>WR: createPendingForRole(ceo_initial_approval, Executive Officer)
    WR->>DB: WorkflowApproval firstOrCreate(pending)
    WR->>M: PurchaseRequestActionRequired → first Executive Officer
    C->>M: PurchaseRequestStatusUpdated → requester
    C-->>BO: redirect to queue, flash "Earmark approved and forwarded to CEO for approval."
```

### 2.3 Sequence — defer, export, amend (summary)

| Action | Server steps (in order) | Source |
|---|---|---|
| Defer | Inline validation → `WorkflowApproval` updateOrCreate (`rejected`, `rejection_reason`) → PR `status=rejected`, `rejection_reason`, `rejected_by`, `rejected_at`, `current_step_notes` (if remarks) → observer logs `status_changed` + `rejected` and **releases reserved department budget** → mail requester → redirect with "Purchase request has been deferred." | `BudgetEarmarkController.php:141-186`, `PurchaseRequestObserver.php:88-119` |
| Export | Allowed if status is `budget_office_review` **or** `earmark_id` is set (else 404) → if no `earmark_id`, mint one inside a transaction with up to 5 retries on unique violation → load template → fill cells → download `Earmark-{earmark_id}.xlsx`, delete temp file | `BudgetEarmarkController.php:192-226` |
| Amend | 404 without `earmark_id`; 403 while `budget_office_review` → inline validation → field-by-field diff → recompute `funding_source` → OOE diff (and re-sync `estimated_total` from OOE sum if sum > 0) → remarks diff (trim-aware) → if nothing changed: "No changes detected." → save → activity `earmark_amended` with old/new values | `BudgetEarmarkController.php:252-393` |

---

## 3. Data model

### 3.1 Earmark-related columns on `purchase_requests` `[EXISTING]`

| Column | DB type | Model cast | Owner in this module | Notes |
|---|---|---|---|---|
| `earmark_id` | string, nullable, **unique** | — | auto | `EM-MMYY-####` (`PurchaseRequest.php:224-242`) |
| `estimated_total` | decimal(15,2) | `decimal:2` | Budget (approved total) | Created by requester as item total; **overwritten** by approved total on approve |
| `date_needed` | date, nullable | `date` | Budget | Requester leaves null; Budget form posts **today** (see §4.3, finding F-01) |
| `earmark_date_to` | date, nullable | `date` | Budget | End of earmark validity, printed in A7 |
| `fund_cluster_code` | string(2), nullable | — | Budget | `01`, `05`, `06`, `07` |
| `fund_details` | string(255), nullable | — | Budget | Free text, optional preset |
| `funding_source` | string, nullable | — | calculated | `formatFundingSourceFromFundCluster()`; printed B10 |
| `procurement_type` | string, nullable | — | Budget | Free text typed by the Budget Office (presets: Supplies and Materials, Equipment, Infrastructure, Services, Consulting Services). Printed in capitals before the PR number (B14) |
| `pr_title` | string(255), nullable | — | Requester | PR title from the request form. **Not** edited or printed by the earmark |
| `legal_basis` | **string(255)**, nullable | — | Budget | Validation allows 500 chars (finding F-14) |
| `earmark_programs_activities` | text, nullable | — | Budget | A16 |
| `earmark_responsibility_center` | string(255), nullable | — | Budget | A17 |
| `earmark_object_expenditures` | json, nullable | `array` | Budget | See §3.2 |
| `current_step_notes` | text, nullable | — | shared | Holds Budget remarks (B13, shown to CEO) — also overwritten by defer remarks and amend remarks |
| `status`, `status_updated_at` | | | workflow | |
| `rejection_reason`, `rejected_by`, `rejected_at` | | | defer | |
| `budget_code` | string, nullable | — | **unused** by this module | `[UNVERIFIED]` Q-10 |

Migrations: `2025_11_13_235150_add_earmark_and_resolution_to_purchase_requests.php`, `2026_03_10_132600_add_earmark_fields_to_purchase_requests_table.php`, `2026_03_10_161728_add_earmark_object_expenditures_to_purchase_requests_table.php`, `2026_03_11_161115_add_pr_title_to_purchase_requests_table.php`, `2026_03_12_110900_add_fund_cluster_fields_to_purchase_requests_table.php`, `2025_10_19_000005_make_procurement_fields_nullable_in_purchase_requests.php`.

### 3.2 Object of Expenditures JSON shape `[EXISTING]`

```jsonc
// purchase_requests.earmark_object_expenditures
[
  { "code": "(50213040-02)", "description": "R & M School Buildings", "amount": "15000.00" },
  { "code": null,            "description": "Other supplies",          "amount": null }
]
```

- All three keys are always present after normalization. Each may be `null`.
- Rows where code, description **and** amount are all empty are dropped.
- An empty list is stored as `NULL`, not `[]`.
- `amount` is stored as whatever the request sent (string or number). There is no rounding. Treat it as a decimal string.
- There is **no** chart-of-accounts (UACS) table. Codes are free text, max 50 characters. The template example uses the format `(5020321003)` with parentheses as part of the code.

### 3.3 Related tables `[EXISTING]`

| Table | Use in this module |
|---|---|
| `workflow_approvals` | Row `(purchase_request_id, step_name='budget_office_earmarking')` is created as `pending` by Supply activate and set to `approved` or `rejected` by Budget. Budget creates the `ceo_initial_approval` pending row. |
| `purchase_request_activities` | Timeline. Actions written during this module: `status_changed`, `notes_added`, `rejected` (observer) and `earmark_amended` (controller). `action` is an **enum** column; adding actions needs a migration (see `2026_03_11_114650_add_earmark_amended_to_purchase_request_activities_action.php`). |
| `purchase_request_items` | Read-only reference (items, lots, lot children). Column `approved_budget` exists ("After earmarking") but is **never written** by this module. |
| `department_budgets` | Not read by the incumbent earmark screens. Proposed read-only panel in §8 (`[NEW]`). |
| `documents` | Document type `earmark_document` exists in the enum. The export is **not** stored as a document. |

---

## 4. Functional requirements (existing)

All requirements in this section are `[EXISTING]` unless tagged otherwise. Findings that look like defects are numbered `F-nn` and discussed in §7.

### 4.1 FR-Q — Earmark queue (`BudgetEarmarkController@index`, `index.blade.php`)

| ID | Requirement | Source |
|---|---|---|
| FR-Q1 | Two tabs: **Pending Earmarks** and **Earmarked**, each with a count badge (total, not page count). | `index.blade.php:14-44` |
| FR-Q2 | Pending = PRs with `status = budget_office_review`, eager loads `requester`, `department`, sorted `latest()` (newest `created_at` first), 15 per page, page param `pending_page`. | `BudgetEarmarkController.php:25-28` |
| FR-Q3 | Earmarked = PRs with `earmark_id` set and status ≠ `budget_office_review` (**any** other status, including `rejected` and `cancelled`), newest first, 15 per page, page param `earmarked_page`. | `BudgetEarmarkController.php:30-34` |
| FR-Q4 | Pending columns: PR #, Requester, Department, Purpose (truncated), Est. Total (₱, 2 dp), action **Review**. | `index.blade.php:67-91` |
| FR-Q5 | Earmarked columns: Earmark #, PR #, Requester, Department, Status (humanized), Total, actions **Amend** and **Export**. | `index.blade.php:131-167` |
| FR-Q6 | Empty states: "No requests awaiting earmark." / "No earmarked requests found." | `index.blade.php:97`, `:174` |
| FR-Q7 | Each tab's paginator keeps the other tab's page in the query string. Active tab comes from `session('active_tab', 'pending')`, which nothing sets. | `index.blade.php:14`, `:105`, `:182` |
| FR-Q8 | No search, filter, or column sorting. | — |
| FR-Q9 | Budget dashboard card shows the pending count and links to the queue. | `dashboard/budget.blade.php:4`, `:33-40` |

### 4.2 FR-R — Review page (`BudgetEarmarkController@edit`, `edit.blade.php`)

| ID | Requirement | Source |
|---|---|---|
| FR-R1 | Only for PRs in `budget_office_review`; otherwise **403**. | `BudgetEarmarkController.php:41` |
| FR-R2 | Loads `items`, `requester`, `activities.user`, `department`, `documents`. (`documents` is loaded but not shown.) | `:42` |
| FR-R3 | Loads the `ceo_initial_approval` approval and shows "CEO Comments" if present. The CEO step happens **after** Budget, so this block is normally empty. | `:45-47`, `edit.blade.php:32-37` |
| FR-R4 | Header: "Earmark Review: {pr_number}", earmark ID badge if already minted, **Export Earmark** button. | `edit.blade.php:4-23` |
| FR-R5 | PR summary card: Requester, Department, Estimated Total, Purpose with "copy to remarks" button. | `partials/summary.blade.php` |
| FR-R6 | Section order on the page: Summary → (CEO comments) → **Object of Expenditures** → **PR Items (Reference)** → Procurement Details → Earmark Details → Budget Approval → actions → (hidden) Deferral form → Activity Timeline. | `edit.blade.php:28-423` |
| FR-R7 | PR Items reference table: lot headers (uppercase name, unit "lot", qty 1, unit cost, total) followed by indented children (`↳ qty unit, name`); standalone items show name, unit, qty, unit cost, total (`estimated_total_cost` or qty × unit cost). | `partials/pr-items.blade.php` |
| FR-R8 | Object of Expenditures editor: starts with saved rows or one empty row; **Add Row**; remove row disabled when only one row is left. | `edit.blade.php:45-125` |
| FR-R9 | Approve and Defer are two separate forms. The approve form must close before the deferral form so hidden required fields do not block approval (covered by a test). | `BudgetEarmarkExportTest.php:122` |
| FR-R10 | Client-side guard: approve is blocked with `alert()` if remarks are blank after trim. | `edit.blade.php:459-469` |
| FR-R11 | Defer UI: **Defer Request** reveals the hidden deferral form at the bottom and focuses the reason. **Cancel Deferral** hides and clears it. If the reason is under 10 characters, a modal (`x-rejection-reason-modal`) opens instead of submitting. | `edit.blade.php:365-511` |
| FR-R12 | **Copy from purpose** (two buttons: summary card and remarks label) overwrites remarks with the PR purpose text. | `edit.blade.php:445-456` |
| FR-R13 | Activity Timeline (`x-pr-timeline`) at the bottom. | `edit.blade.php:416-423` |
| FR-R14 | Cancel link returns to the queue. No unsaved-changes warning. | `edit.blade.php:360-363` |

### 4.3 Field dictionary — Approve (`PUT budget.purchase-requests.update`)

Validation source: `app/Http/Requests/BudgetEarmarkRequest.php:23-41`. Persistence: `BudgetEarmarkController.php:82-129`. Template cells: `EarmarkExportService.php`.

| # | Request key → column | Purpose | Type | UI default | Validation | Req. | Dependencies | Kind | Prints to |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `approved_budget_total` → `estimated_total` | Amount the Budget Office approves | decimal (₱) | current `estimated_total`, 2 dp | `required`, `numeric`, `min:0` | **Yes** | None. Not checked against OOE sum, item total, or department budget. | Editable | C19 **only** when no OOE row has an amount |
| 2 | `date_needed` → `date_needed` | Labelled "Current Date" — in effect the earmark date | date | **today**, read-only input | `required`, `date` | **Yes** | Lower bound for `earmark_date_to` | Auto (posted by form) | **Not printed** |
| 3 | `earmark_date_to` → `earmark_date_to` | End of earmark validity | date | saved value or empty | `nullable`, `date`, `after_or_equal:date_needed` | No | ≥ #2 (today) | Editable | A7 "… to {F j, Y}" |
| 4 | `fund_cluster_code` → `fund_cluster_code` | Fund cluster | enum string | saved value or "Select Fund Cluster" | `nullable`, `in:01,05,06,07`, `required_with:fund_details` | No (yes if #5 given) | Clearing it clears #5 (client) | Editable (select) | via #6 → B10 |
| 5 | `fund_details` → `fund_details` | Sub-fund description | string ≤ 255 | saved value | `nullable`, `string`, `max:255` | No | Input disabled (so not posted) while #4 is empty. Preset list: only `01` has one option: "General Fund - New General Appropriations - Specific Budget of National". Free text allowed for every cluster. | Editable (select + text) | via #6 → B10 |
| 6 | — → `funding_source` | Display string of fund | string | live "Will be saved as: …" preview | — | — | `formatFundingSourceFromFundCluster(#4, #5)`. Returns `null` for unknown/empty cluster. | **Calculated (server)** | B10 |
| 7 | `procurement_type` → `procurement_type` | Procurement type, e.g. "Supplies and Materials" or "Feeds" | string ≤ 100, whitespace collapsed | saved value | `required`, `string`, `max:100` | **Yes** | Copied to replacement PRs by `AoqService.php` | Editable (combobox + preset chips) | B14 prefix, in capitals |
| 8 | — | (Removed: the earmark no longer edits `pr_title`; the procurement type is the B14 prefix) | — | — | — | — | — | — | — |
| 9 | `legal_basis` → `legal_basis` | Legal authority (e.g. "Section 86 of RA 9184") | string | saved value | `nullable`, `string`, `max:500` (**column is 255**, F-14) | No | — | Editable | B11 |
| 10 | `earmark_programs_activities` → same | Programs / projects / activities covered | text ≤ 1000 | saved value | `nullable`, `string`, `max:1000` | No | — | Editable (textarea) | A16 |
| 11 | `earmark_responsibility_center` → same | Responsibility center (office) | string ≤ 255 | saved value | `nullable`, `string`, `max:255` | No | — | Editable | A17 |
| 12 | `earmark_object_expenditures[]` → same | Breakdown by account code | array of rows | saved rows or one empty row | `nullable`, `array` | No | Normalized (§3.2) | Editable (repeater) | A19+ / C19+ |
| 12a | `…[*].code` | Account code | string | — | `nullable`, `string`, `max:50` | No | Trimmed | | A (with description) |
| 12b | `…[*].description` | Account description | string | — | `nullable`, `string`, `max:255` | No | Trimmed | | A |
| 12c | `…[*].amount` | Amount for that code | decimal | — | `nullable`, `numeric`, `min:0` | No | Not summed or checked against #1 on approve | | C |
| 13 | `remarks` → `current_step_notes` | Remarks for CEO and document | text | **empty** (saved notes are not prefilled) | `required`, `string`, `min:1` + server rejects whitespace-only | **Yes** | "Copy from purpose" | Editable | B13; shown to CEO as "Budget Office Remarks" (`ceo/purchase_requests/show.blade.php:42-47`) |
| 14 | — → `earmark_id` | Earmark number | `EM-MMYY-####` | — | unique | — | Minted if empty (no retry here, F-09) | **Auto** | A6 |
| 15 | — → `status`, `status_updated_at` | Workflow | — | — | — | — | `ceo_approval` | Auto | — |

Custom messages (`BudgetEarmarkRequest.php:49-60`): approved total required/numeric; date needed required; procurement type required/invalid; "Remarks are required to forward to CEO for approval."; "The earmark end date must be on or after the date needed." Whitespace-only remarks: "Remarks cannot be empty or contain only spaces." (`BudgetEarmarkController.php:59-61`).

Values **not** entered by the officer but printed: requester name (B12), PR number and PR created date (B14), date printed (A7, B27).

### 4.4 Approve side effects (in execution order) `[EXISTING]`

| # | Effect | Source |
|---|---|---|
| 1 | `WorkflowApproval::updateOrCreate` on `(pr, 'budget_office_earmarking')`: `step_order=2`, `approver_id=approved_by=Auth::id()`, `status=approved`, `remarks`, **`assigned_at = now()->subDay()`**, `responded_at=now()`, **`days_to_respond=1`** (hard-coded, F-08). Note: `WorkflowRouter::getStepOrder()` maps this step to `1`; the controller writes `2`. | `BudgetEarmarkController.php:64-79`, `WorkflowRouter.php:19` |
| 2 | Mint `earmark_id` if empty. | `:82-84` |
| 3 | Assign fields #1–#13; `funding_source` recomputed. | `:87-126` |
| 4 | `status = ceo_approval`, `status_updated_at = now()`, single `save()`. **No DB transaction** around steps 1–6. | `:127-129` |
| 5 | Observer: activity `status_changed` (Budget Office Review → CEO Approval), activity `notes_added` (remarks). No activity records the earmark values themselves. | `PurchaseRequestObserver.php:71-77`, `:141-149` |
| 6 | `WorkflowRouter::createPendingForRole($pr, 'ceo_initial_approval', 'Executive Officer')` — first user with the role by `id`; queued mail `PurchaseRequestActionRequired`. | `:132`, `WorkflowRouter.php:35-57` |
| 7 | Queued mail `PurchaseRequestStatusUpdated(pr, 'budget_office_review', 'ceo_approval')` to requester. | `:134-136` |
| 8 | Redirect to queue with flash `status`. | `:138` |
| 9 | Department budget reservation is **not** changed, even when the approved total differs from the item total. Reservation always uses `calculateTotalCost()` (sum of qty × unit cost). | `PurchaseRequest.php:174-218` |

### 4.5 Field dictionary — Defer (`POST budget.purchase-requests.reject`)

Inline validation (`BudgetEarmarkController.php:145-148`). There is no Form Request.

| Key → column | Purpose | Validation | Req. | Notes |
|---|---|---|---|---|
| `rejection_reason` → `rejection_reason`, also on approval row | Why the PR is deferred | `required`, `string`, `min:10` | **Yes** | Client modal at < 10 chars after trim |
| `remarks` → `current_step_notes` (if non-empty), approval `remarks` | Extra remarks | `nullable`, `string` | No | **Overwrites** any earlier Budget remarks |

Side effects: approval row `status=rejected`, `rejection_reason`, fake `assigned_at`/`days_to_respond`; PR `status=rejected`, `rejected_by`, `rejected_at`, `status_updated_at`; observer logs `status_changed` and `rejected` and **releases the department budget reservation**; mail requester; flash "Purchase request has been deferred." An `earmark_id` minted earlier by a preview export **stays** on the rejected PR (F-04).

### 4.6 FR-E — Export (`GET budget.purchase-requests.export-earmark`)

| ID | Requirement | Source |
|---|---|---|
| FR-E1 | Allowed when `status = budget_office_review` (preview) or `earmark_id` is set; otherwise 404. | `BudgetEarmarkController.php:194-197` |
| FR-E2 | If `earmark_id` is empty, mint and save it (transaction, up to 5 attempts on `UniqueConstraintViolationException`). This is a **write on a GET request** and logs no activity. | `:200-216` |
| FR-E3 | Exports **saved** data only. Anything typed into the review form but not yet submitted is not in the file. | `:218-221` |
| FR-E4 | File name `Earmark-{earmark_id}.xlsx`; temp file deleted after send. | `:223-225` |
| FR-E5 | Throws a plain `\Exception` (500) when the template file is missing. | `EarmarkExportService.php:19-21` |
| FR-E6 | Template is not in git (`15-known-gaps.md`). | — |

Cell mapping: §6.

### 4.7 FR-A — Amend (`budget.purchase-requests.amend` / `amend-earmark`)

| ID | Requirement | Source |
|---|---|---|
| FR-A1 | Amend page: 404 without `earmark_id`. Save: 404 without `earmark_id`, **403 while `budget_office_review`**. The show page does **not** have the 403 check. | `BudgetEarmarkController.php:233`, `:254-255` |
| FR-A2 | Allowed in every other status, including `rejected`, `cancelled`, `completed`. | — |
| FR-A3 | Page: header with PR number and earmark ID, Export and Back buttons; summary; PR items; amend form; amendment history. | `amend.blade.php` |
| FR-A4 | Amendable fields: OOE rows, fund cluster, fund details, legal basis, earmark date to, programs/activities, responsibility center, remarks. **Not** amendable: approved total (directly), procurement type, date needed. | `AmendEarmark.php` |
| FR-A5 | Validation: same as approve for shared fields, but `earmark_date_to` has **no** `after_or_equal` rule, and `remarks` is `nullable`, `max:2000`. `fund_cluster_code` and `fund_details` are `sometimes`. | `:257-269` |
| FR-A6 | Diff per scalar field (dates compared as `Y-m-d` strings). Only changed fields are written and logged. | `:286-304` |
| FR-A7 | `funding_source` recomputed whenever cluster or details are submitted; logged only if the string changes. | `:307-318` |
| FR-A8 | OOE compared after normalization (JSON string compare). If changed: save, and set `estimated_total` = sum of row amounts **if the sum > 0**, otherwise keep the old total. The total change is **not** included in the logged old/new values. | `:321-368` |
| FR-A9 | Remarks compared after trim; written to `current_step_notes` (which prints in B13). The textarea is prefilled with the current notes and its placeholder says "Reason for amendment (e.g., price adjustment after canvassing)". | `:371-381`, `amend.blade.php:292-300` |
| FR-A10 | No changes → flash "No changes detected." | `:383-385` |
| FR-A11 | Success → one activity `earmark_amended` with `old_value`/`new_value` maps and description "Earmark amended: N field(s) updated"; flash "Earmark amended successfully. N field(s) updated." No mail. | `:387-392`, `PurchaseRequestActivityLogger.php:520-536` |
| FR-A12 | Amendment history: 10 per page, newest first, paginated by AJAX (`X-Requested-With`) returning the partial; each entry shows description, time, author, and per-field old (strikethrough) → new. Arrays are shown as **raw JSON**. | `:237-246`, `partials/amendment-history.blade.php:27-43` |

### 4.8 Calculations and formatting rules `[EXISTING]`

| Rule | Definition | Source |
|---|---|---|
| Earmark ID | `EM-` + `now()->format('my')` + `-` + 4-digit sequence. Sequence = last `earmark_id` with the same prefix (string sort) + 1, starting at 1. Resets monthly. | `PurchaseRequest.php:224-242` |
| Fund cluster labels | `01` Regular Agency Fund · `05` Off-Budgetary Fund · `06` Income Generating Enterprise · `07` Trust Receipts | `PurchaseRequest.php:443-454` |
| Funding source string | No/unknown cluster → `null`. Details trimmed and any trailing `(NN)` removed. Empty details → `"{Label} ({code})"`. Else `"{Label} - {details} ({code})"`. | `PurchaseRequest.php:465-485` (client duplicate: `edit.blade.php:186-199`, `amend.blade.php:163-176`) |
| OOE normalization | Trim code/description; drop fully empty rows; empty strings → `null`; `[]` → `null`. | `BudgetEarmarkController.php:103-122`, `:325-349` |
| OOE label in document | `code` + `. ` + `description`; code only; or description only. | `EarmarkExportService.php:164-172` |
| PR info line (B14) | `[{PROCUREMENT TYPE} ]PR. NO. {number}[ DATED: {created m.d.Y}]`, e.g. `SUPPLIES AND MATERIALS PR. NO. 1126.0001 DATED: 11.19.2026`. If `pr_number` matches `PR-MMYY-####`, it prints as `MMYY.####`. | `ProcurementTypes::purchaseRequestLine()` |
| Approved total sync | Approve: none. Amend: total = OOE sum when OOE changed and sum > 0. | `BudgetEarmarkController.php:359-366` |
| Money display | `₱` + `number_format(x, 2)` (comma thousands, 2 dp). | views |
| Status display | `ucwords(str_replace('_', ' ', status))`; `rejected` is called **Deferred** in Budget copy. | `index.blade.php:151` |

---

## 5. Permissions and authorization

| Layer | Rule | Source | Tag |
|---|---|---|---|
| Route middleware | All 7 routes inside `role:Budget Office` (super-admin gate applies app-wide per `14-routes-and-permissions.md`). | `routes/web.php:160-167` | `[EXISTING]` |
| Form Request | `BudgetEarmarkRequest::authorize()` → `hasRole('Budget Office')` (approve only). | `BudgetEarmarkRequest.php:13-16` | `[EXISTING]` |
| Status guards | edit/update/reject require `budget_office_review` (403). export requires review status or `earmark_id` (404). amend requires `earmark_id` (404) and save forbids review status (403). | controller | `[EXISTING]` |
| Ownership | None. Any Budget Office user can act on any PR. Mail goes only to the **first** Budget Office user (`WorkflowRouter`), but the queue shows all. | — | `[EXISTING]` |
| Permissions | Seeded permissions `create-earmark`, `approve-earmark`, `view-budget-info`, `validate-budget` exist but are **not checked** by these routes. | `01-product-and-roles.md` | `[EXISTING]` |
| Concurrency | No locking. Two officers can approve or amend the same PR at the same time; last write wins. | — | `[EXISTING]` |

**Rebuild rule `[UX]`/`[NEW]`:** move the checks into an `EarmarkPolicy` (§9.6) so the UI can hide buttons from the same source of truth. Keep `role:Budget Office` middleware for parity. Using the seeded permissions instead of the role is `[LOGIC-CHANGE]` LC-12.

---

## 6. Earmark document generation

### 6.1 Template facts (`storage/app/templates/EarmarkTemplate.xlsx`) `[EXISTING]`

Verified by reading the file with PhpSpreadsheet. Print area `A1:C49`, no merged cells.

| Cell | Static template text | Filled with |
|---|---|---|
| A1–A3 | Republic of the Philippines / Cagayan State University / Tuguegarao City | — |
| A6 | `EARMARK NO. ` | `EARMARK NO. {earmark_id}` |
| A7 | `Dated: ` | `Dated: {now F j, Y}[ to {earmark_date_to F j, Y}]` |
| A10 / B10 | `Fund:` | `funding_source` |
| A11 / B11 | `Legal Basis :` | `legal_basis` |
| A12 / B12 | `Requested By:` | requester name |
| A13 / B13 | `Remarks:` | `current_step_notes` |
| B14 | — | PR info line (§4.8) |
| A16 | `Programs / Projects / Activities :` | prefix + `earmark_programs_activities` |
| A17 | `Responsibility Center :` | prefix + `earmark_responsibility_center` |
| A18 / C18 | `Object of Expenditures` / `Amount` | header |
| A19 / C19 … | — | one OOE row per line; for N > 1 rows, N−1 rows are inserted before row 20 and row 19's style is copied |
| A21–C23 | **Hidden** sample rows (ICT 265,000; Office Equipment 191,700; Furniture 100,000) | not touched (they shift down when rows are inserted) |
| A24 | `STATUS :  ACTIVE` | static, never changed |
| A27 / B27 | `Date/Time Printed :` | B(27 + N−1) = `now F j, Y` (date only) |
| C27 | `Page 1 of 1` | static |
| A29 | `F-BUD-72301` | static form number |

### 6.2 Rules

1. No OOE rows → C19 = `estimated_total`.
2. OOE rows but no row has an amount → C19 = `estimated_total`.
3. Otherwise each row's amount goes in its own C cell. **There is no total row in the template** and the export does not write one, so the printed earmark never shows the sum or reconciles it to the approved total.
4. "Dated" and "Date/Time Printed" both use the time of export. Exporting the same earmark on two days gives two different "Dated" values (F-02).

### 6.3 Rebuild requirements

- Keep generation on the server (PhpSpreadsheet). React must not build the document (`17-toolchain.md`). `[EXISTING]`
- Extract the cell-filling logic into one pure function that returns a **cell map** (`array<string, string|float>`). Use it for both the `.xlsx` and the in-app preview so they cannot drift. `[NEW]`
- Clear the hidden sample rows 21–23 in the template or in code, so stale data can never be un-hidden and printed. `[LOGIC-CHANGE]` LC-11 (document content).
- Optional total row: `[LOGIC-CHANGE]` LC-11, needs the campus template owner (Q-2).

---

## 7. UX evaluation of the current interface

Severity: **H** = can cause a wrong financial record or a wrong decision; **M** = slows the officer or causes rework; **L** = polish.

### 7.1 Correctness and data-integrity problems surfaced through the UI

| ID | Sev | Problem | Evidence | Why fix it |
|---|---|---|---|---|
| F-01 | H | A read-only field labelled **"Current Date"** posts today's date into `date_needed`, silently replacing the column's meaning. The officer cannot see or set the real "date needed", and the earmark validity start is never stored. | `edit.blade.php:141-143`, `BudgetEarmarkController.php:88` | A field whose label, column name, and use disagree will be misread by every future developer and report. |
| F-02 | H | The printed "Dated" date is the **export** date, not the approval date. Re-exports change an official document. | `EarmarkExportService.php:48-60` | An earmark's date is part of the audit trail. It must be stable. |
| F-03 | H | **Export during review saves nothing from the form.** An officer who fills the form and clicks Export (to check the printout) gets a document with old or blank values. | `edit.blade.php:16-20`, FR-E3 | The obvious "check before approving" action produces a wrong document. |
| F-04 | H | Export during review **mints an earmark number** on a GET. Numbers are burned by previews; a later defer leaves a rejected PR with an earmark number that appears in the "Earmarked" tab with an **Amend** button. | FR-E2, FR-Q3, FR-A2 | Earmark numbers are an official series. Gaps and numbered-but-deferred PRs cause reconciliation questions. |
| F-05 | H | Approved total is typed by hand, far from the OOE table, and never compared to the OOE sum. The printed document shows OOE amounts with no total. Amend re-syncs the total from OOE, approve does not. | `edit.blade.php:327-337`, FR-A8 | The approved figure and its breakdown can disagree on the same earmark. |
| F-06 | H | One remarks column serves three purposes: approval remarks (printed, shown to CEO), deferral remarks, and **amendment reason**. Typing "price adjusted after canvass" in Amend replaces the official remarks printed on the earmark. | FR-A9, §4.5 | The amendment reason belongs in the audit log, not on the certified document. |
| F-07 | M | Amend is allowed on deferred, cancelled and completed PRs, and the amend form drops the `earmark_date_to ≥ date` rule. | FR-A2, FR-A5 | Editing an earmark for a dead PR has no business meaning and invites mistakes. |
| F-08 | M | Approval log records fake timing (`assigned_at = yesterday`, `days_to_respond = 1`) and overwrites the real `assigned_at` written when Supply activated the PR. | §4.4 #1 | Any turnaround report built on `workflow_approvals` is wrong. |
| F-09 | M | Approve mints `earmark_id` without retry and outside a transaction. A unique clash gives a 500 after the approval row is already written. | `BudgetEarmarkController.php:64-84` | Partial writes on the main approval action. |
| F-10 | M | No record of **what** was approved. Only status and remarks are logged; the earmark values at approval time are not. | §4.4 #5 | Amendment history has no baseline to diff against. |
| F-14 | M | `legal_basis` validation allows 500 characters; the column is varchar(255). On PostgreSQL (rebuild target) this raises an error. | `BudgetEarmarkRequest.php:33`, migration `2026_03_10_132600` | Server error on valid-looking input. |

### 7.2 Interaction and layout problems

| ID | Sev | Problem | Evidence | Why fix it |
|---|---|---|---|---|
| U-01 | M | Pending queue is sorted **newest first**. The oldest request (most overdue) is on the last page. No age shown. | `BudgetEarmarkController.php:27` | A work queue should surface what has waited longest. |
| U-02 | M | No search or filter (by PR #, department, requester, amount, status). | FR-Q8 | The Earmarked list grows without bound; finding one earmark to amend or reprint means paging. |
| U-03 | L | Changing page on the Earmarked tab reloads to the Pending tab (tab state not in URL). | FR-Q7 | Loses place on every page change. |
| U-04 | M | Earmarked tab mixes active, deferred and cancelled PRs with the same blue badge. | FR-Q3, `index.blade.php:150-152` | Officer cannot tell live earmarks from dead ones. |
| U-05 | M | Section order fights the task: the OOE editor comes **before** the officer has seen the items, the fund, or the total; the item reference table sits between OOE and the rest of the form; the approved total and remarks are at the very bottom. | FR-R6 | The officer scrolls up and down to cross-check items against OOE against total. |
| U-06 | M | Inputs, reference data and history are in one long column at `max-w-5xl`; no summary stays visible while scrolling. | `edit.blade.php:26` | High cognitive load; easy to approve without seeing the total. |
| U-07 | M | Defer form is hidden at the bottom of the page and revealed in place; the modal only explains the 10-character rule after a failed submit. | FR-R11 | Destructive action without a clear confirmation; validation feedback after the fact. |
| U-08 | M | Approve has no confirmation and no summary of what will be sent to the CEO. | `edit.blade.php:369` | Irreversible, outward-facing action (mail to CEO and requester). |
| U-09 | L | Remarks validation uses a browser `alert()`. | `edit.blade.php:464` | Not accessible, not consistent, blocks the page. |
| U-10 | L | Help text exposes template internals ("Maps to cell B14", "A19–C19+"). | `edit.blade.php:69`, `:293`, `:302`, `:311`, `:320`, `:353` | Meaningless to the officer; describes the implementation, not the outcome. |
| U-11 | L | Two "copy purpose" buttons; the summary one only has a hover tooltip and no visible label. | FR-R12 | Duplicated, partly invisible control. |
| U-12 | L | "CEO Comments" block on a page the CEO has not reached yet. | FR-R3 | Dead UI. |
| U-13 | M | No unsaved-changes protection and no draft. Leaving the page (or the session expiring) loses all input. | FR-R14 | Earmarks with many OOE rows take time; losing them is costly. |
| U-14 | M | OOE editor: free-text code with no help, no running total, every row repeats its labels, amounts are bare number inputs (no thousands separators, mouse-wheel changes values). | `edit.blade.php:80-120` | Error-prone data entry of the most important numbers. |
| U-15 | L | Fund details uses a select **and** a text box for the same value; the select appears only for cluster 01. | `edit.blade.php:229-250` | Two controls for one value. |
| U-16 | M | Department budget position (allocated / reserved / available) is not visible while earmarking. | — | The officer certifies availability of funds without seeing the budget. |
| U-17 | L | Amendment history shows OOE changes as raw JSON. | FR-A12 | Unreadable diff for the most frequently amended field. |
| U-18 | L | Fund-cluster config (labels, presets, preview logic) is copied into two Blade files and also lives in the model. | §4.8 | Three copies drift. |
| U-19 | L | Saved remarks are not prefilled on the review page (the old value is lost from view). | `edit.blade.php:351` | Re-typing after a validation round-trip or revisit. |
| U-20 | L | Header Export button looks like a safe download but has a side effect (F-04). | `edit.blade.php:16-20` | Misleading affordance. |

### 7.3 Accessibility problems

| ID | Problem | Evidence |
|---|---|---|
| A-01 | OOE row labels are not tied to inputs (`<label>` without `for`, inputs without `id`), repeated per row. | `edit.blade.php:83-110` |
| A-02 | Remove-row button is icon-only with no accessible name. | `edit.blade.php:112-117` |
| A-03 | Copy-purpose button in the summary is icon-only; its text is a hover-only tooltip. | `partials/summary.blade.php:21-28` |
| A-04 | Errors are not announced and not summarized; `alert()` steals focus. | `edit.blade.php:464` |
| A-05 | Amendment diffs rely on red strikethrough vs green colour. | `partials/amendment-history.blade.php:38-40` |
| A-06 | Tabs are plain buttons without `role="tab"`/`aria-selected`. | `index.blade.php:17-42` |

---

## 8. Redesigned experience

### 8.1 Design principles for this module

1. **The officer certifies money.** The total, its breakdown and the fund are always visible and always reconciled before approval.
2. **What you see is what prints.** The preview and the `.xlsx` come from the same server function and reflect unsaved input.
3. **Nothing official happens by accident.** Numbers are minted, mail is sent, and statuses change only on an explicit, confirmed action.
4. **One screen per job.** Review and amend share one workspace; reference data sits beside the form, not between its sections.
5. **Expert speed.** Keyboard-first data entry, sensible defaults, no repeated typing.

Visual direction (`[UX]`): Impeccable **Operate** mode (`17-toolchain.md`). Neutral surfaces, CagSU maroon as the single accent for primary actions and focus rings, gold only for "needs attention" badges. Tabular numerals (`font-variant-numeric: tabular-nums`) for every amount. 8-px spacing grid; 14-px body text; 12-px meta text; no gradients on headers (the current maroon→orange gradient bars are removed). Dark mode follows the starter's `class` strategy if present.

### 8.2 Layout decision

| Option | Fit for this task | Verdict |
|---|---|---|
| Multi-step wizard | Steps would be Funding → OOE → Details → Decision. The officer often goes back (changing fund changes OOE; changing OOE changes total). Wizards hide earlier answers and make cross-checking slow. Good for novices; this is a daily expert task. | Rejected |
| Tabbed form | Hides validation errors in inactive tabs; same cross-checking cost. | Rejected |
| Long single page (current) | Everything is reachable but nothing stays in view; reference data interrupts the form. | Rejected |
| **Split-panel single-page workspace** | Left: the form, in task order. Right: a sticky context rail with the numbers that must agree (OOE sum, approved total, PR total, department budget), PR facts, and the live document preview. Sticky action bar at the bottom. | **Chosen** |

Why split-panel wins here: the core risk is a mismatch between three numbers and the fund. Keeping them on screen at all times removes the scroll-and-compare loop (U-05, U-06) and makes the reconciliation state the gate for the Approve button.

### 8.3 Information architecture

```mermaid
flowchart TD
    D["Dashboard card<br/>Pending earmarks: n · oldest: x days"] --> Q
    Q["Earmark Queue<br/>/budget/purchase-requests"] -->|Review| W["Earmark Workspace — review mode<br/>/budget/purchase-requests/:id/edit"]
    Q -->|Earmarked tab → Open| A["Earmark Workspace — amend mode<br/>/budget/purchase-requests/:id/amend"]
    W -->|Approve & forward| Q
    W -->|Defer| Q
    W -->|Preview / Export| X[(Earmark .xlsx)]
    A -->|Save amendment| A
    A -->|Export| X
    W -. read-only links .-> P[PR detail / attachments]
```

### 8.4 Screen 1 — Earmark Queue

#### Wireframe (desktop ≥ 1280 px)

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Earmarks                                                                                   │
│ Review purchase requests and issue earmarks.                                               │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ [ Pending  12 ]  [ Earmarked ]                                     (tabs, ?tab= in URL)   │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ 🔍 Search PR #, earmark #, requester, purpose…   Department ▾   Amount ▾   [Clear]         │
├──────┬───────────────┬─────────────────┬──────────────────┬──────────────┬────────┬───────┤
│ Age ▲│ PR #          │ Requester       │ Department       │ Purpose      │ Amount │       │
├──────┼───────────────┼─────────────────┼──────────────────┼──────────────┼────────┼───────┤
│ 9 d ●│ PR-1026-0031  │ J. Dela Cruz    │ College of Eng.  │ Lab suppl… ⓘ │ 48,200 │Review→│
│ 4 d  │ PR-1126-0004  │ M. Santos       │ Admin Office     │ Office ch…   │ 12,500 │Review→│
│ ⟳ Draft saved 2 h ago (badge shown when a draft exists)                                    │
├──────┴───────────────┴─────────────────┴──────────────────┴──────────────┴────────┴───────┤
│ Showing 1–15 of 12                                                    ‹ 1 2 › 15 / page ▾ │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

Earmarked tab columns: Earmark # · PR # · Department · Status · Approved total · Earmarked on · Last amended · actions (**Open**, **Export** in a row menu). Status filter defaults to **Active** (excludes `rejected`, `cancelled`); options: Active · Completed · Deferred/Cancelled · All.

#### Behaviour

| Element | Behaviour | Tag |
|---|---|---|
| Default sort (Pending) | Oldest `status_updated_at` first (time waiting in Budget). Column headers sortable server-side. | `[UX]` |
| Age | Days since entering `budget_office_review` (`status_updated_at`). Gold dot at ≥ 3 working days. Threshold is `[UNVERIFIED]` Q-6; make it a config value. | `[NEW]` |
| Search | Debounced 300 ms, server-side, `ILIKE` on `pr_number`, `earmark_id`, requester name, purpose. Keeps tab, filters and page in the URL (`preserveState`, `replace`). | `[UX]` |
| Row click | Whole row is a link to the workspace (keyboard: rows are focusable, `Enter` opens). | `[UX]` |
| Purpose | Single line, truncated; full text in a tooltip and in `title`. | `[UX]` |
| Counts | Tab badge = total pending (server). | `[EXISTING]` |
| Pagination | 15 per page default (parity), selector 15/30/50. | `[UX]` |

#### States

| State | Display |
|---|---|
| Loading (filter change) | Keep table, dim rows to 60 % opacity, thin progress bar at top. Initial load is server-rendered; no skeleton needed. |
| Empty — Pending, no filters | Icon + "No requests are waiting for an earmark." + secondary text "New requests appear here when the Supply Office activates them." |
| Empty — filters active | "No requests match your filters." + **Clear filters** button. |
| Error (network) | Inline banner above table: "Couldn't load requests. **Retry**". |
| Flash after approve/defer | Toast (shadcn `Sonner`): "EM-1126-0042 approved and sent to the CEO." / "PR-1126-0004 deferred. The requester was notified." |

### 8.5 Screen 2 — Earmark Workspace (review mode)

#### Wireframe (desktop ≥ 1280 px)

```text
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│ ← Earmarks   PR-1026-0031 · Lab supplies for Chem 101                  [Budget Office Review]   │
│ College of Engineering · J. Dela Cruz · In Budget for 9 days           Earmark no. assigned on approval │
├───────────────────────────────────────────────────────────┬─────────────────────────────────────┤
│ ① FUNDING                                                  │ ┌ RECONCILIATION ──────────────── ┐ │
│  Fund cluster*      [ 01 · Regular Agency Fund       ▾ ]   │ │ Object of expenditures  48,200.00│ │
│  Fund details       [ General Fund – New General … ▾✎]     │ │ Approved total          48,200.00│ │
│  Prints as: Regular Agency Fund – General Fund … (01)     │ │ ✓ Totals match                   │ │
│  Procurement type*  [ Supplies and Materials       ▾ ]     │ │ PR estimated total      48,200.00│ │
│   (Supplies and Materials)(Equipment)(Infrastructure)…    │ │ Difference                   0.00│ │
│  Printed under Remarks: SUPPLIES AND MATERIALS PR. NO. …  │ └──────────────────────────────────┘ │
│                                                            │ ┌ DEPARTMENT BUDGET FY 2026 ────── ┐ │
│ ② OBJECT OF EXPENDITURES                                   │ │ Allocated            1,200,000.00│ │
│  ┌──────────────────┬─────────────────────────┬──────────┐ │ │ Committed              830,500.00│ │
│  │ Code             │ Description             │  Amount  │ │ │ Available              369,500.00│ │
│  ├──────────────────┼─────────────────────────┼──────────┤ │ │ ▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░ 69 % used      │ │
│  │ (5020301000)   ▾ │ Office Supplies Expense │ 30,000.00│⋯│ │ This PR is already reserved.      │ │
│  │ (5020399000)   ▾ │ Other Supplies Expenses │ 18,200.00│⋯│ └──────────────────────────────────┘ │
│  │ + Add line   (Enter on last cell adds a line)          │ │ ┌ REQUEST ───────────────────────── ┐ │
│  ├──────────────────┴─────────────────────────┼──────────┤ │ │ Purpose  Lab supplies for …  ⧉    │ │
│  │                                   Total    │ 48,200.00│ │ │ Items (6) ▸   Attachments (2) ▸   │ │
│  └────────────────────────────────────────────┴──────────┘ │ │ Activity ▸                         │ │
│  Approved total*  [ 48,200.00 ]  [Use line total]          │ └──────────────────────────────────┘ │
│                                                            │ ┌ DOCUMENT PREVIEW ─────── [Expand]┐ │
│ ③ EARMARK DETAILS                                          │ │ EARMARK NO. (assigned on approval)│ │
│  Valid until        [ 2026-12-31 📅 ]  (from 19 Nov 2026)  │ │ Dated: November 19, 2026 to …     │ │
│  Legal basis        [ Section 86 of RA 9184          ▾ ]   │ │ Fund: Regular Agency Fund – …     │ │
│  Programs/Projects/Activities                              │ │ …                                 │ │
│  [ Instruction – laboratory operations              ]      │ └──────────────────────────────────┘ │
│  Responsibility center [ College of Engineering    ▾ ]     │                                     │
│                                                            │                                     │
│                                                            │                                     │
│ ④ DECISION                                                 │                                     │
│  Remarks for the CEO and the earmark*   [Use PR purpose]   │                                     │
│  [ For laboratory supplies of Chem 101, 1st sem.     ]     │                                     │
│  120 / 2000                                                │                                     │
├───────────────────────────────────────────────────────────┴─────────────────────────────────────┤
│ ● Unsaved changes · Draft saved 10:42      [Defer…]   [Save draft]   [Preview ▾]  [Approve & send to CEO →] │
└─────────────────────────────────────────────────────────────────────────────────────────────────┘
```

Grid: `grid-cols-[minmax(0,1fr)_360px] gap-8`, content max width 1400 px. Right rail `position: sticky; top: 72px; max-height: calc(100vh - 72px - 64px); overflow-y: auto`.

#### Section order and rationale `[UX]`

| # | Section | Fields | Why here |
|---|---|---|---|
| ① | Funding | fund cluster, fund details, procurement type | Decides which account codes make sense; first decision the officer makes. |
| ② | Object of Expenditures + approved total | OOE grid, approved total | The core financial entry. Total sits directly under the lines it must match. |
| ③ | Earmark details | valid until, legal basis, programs/activities, responsibility center, PR title | Header text for the document; mostly reused values. |
| ④ | Decision | remarks | Written last, when the officer knows what they are approving. |

Each section heading shows a status chip: *Complete* (all required valid), *Needs attention* (n errors), or nothing (optional only). Clicking a chip scrolls to the first error.

#### Component behaviour

**Fund cluster** — shadcn `Select` with four options from a server-provided list (`fundClusters` prop; one source in PHP, U-18). `[UX]`

**Fund details** — one shadcn `Combobox` (`Command` in a `Popover`) that accepts free text and suggests presets for the selected cluster plus the officer's recently used values for that cluster (derived from existing `fund_details` values on earmarked PRs; no new table). Disabled until a cluster is chosen; clearing the cluster clears it (`[EXISTING]` rule). Live "Prints as:" line shows the server formatting rule mirrored on the client. `[UX]`

**Procurement type** — free-text combobox (presets plus types used on earlier earmarks) with one-click preset chips beneath it, then a live "Printed under Remarks" line showing the B14 text in capitals. Any text up to 100 characters is accepted (e.g. Feeds, Garden tools). Required on approval; no default. `[UX]`

**OOE grid** — editable table, not a card per row.

| Behaviour | Detail | Tag |
|---|---|---|
| Columns | Code (combobox, 180 px) · Description (text, flexible) · Amount (right-aligned money input, 150 px) · row menu (⋯: Duplicate, Move up/down, Remove) | `[UX]` |
| Code combobox | Suggests codes previously used in any earmark (`code` + most recent `description`), ranked by frequency, filtered as you type. Choosing a code fills Description if empty. Free text allowed (no catalog exists). | `[NEW]` (derived data only) |
| Keyboard | `Tab`/`Shift+Tab` move across cells; `Enter` in the last cell of the last row adds a row and focuses its Code; `Ctrl+Backspace` on an empty row removes it; `Alt+↑/↓` move a row. | `[UX]` |
| Money input | Displays `48,200.00`; accepts `48200`, `48,200.5`; normalizes on blur to 2 dp; rejects letters; no spinner; no wheel change; `inputMode="decimal"`. | `[UX]` |
| Running total | Footer row, `aria-live="polite"`. | `[UX]` |
| Row validation | Inline under the cell: code > 50, description > 255, amount negative or not a number. A row with an amount but no code and no description shows a warning ("Add a code or description so this line prints with a label"). | `[UX]` + warning is `[NEW]` (non-blocking) |
| Empty rows | Ignored on save (parity with normalization). At least one visible row always. | `[EXISTING]` |
| Prefill when empty | If no saved OOE, start with one empty row. Optional helper button "Start with one line for the PR total" fills Amount = PR estimated total. | `[UX]` |

**Approved total** — money input. **[Use line total]** copies the OOE sum. When OOE has amounts and the two differ, the reconciliation card turns amber and shows the difference; Approve is **blocked** only if LC-3 is approved, otherwise it requires an explicit "I confirm the totals differ" checkbox in the approve dialog. `[UX]` / `[LOGIC-CHANGE]` LC-3.

**Valid until** — shadcn date picker. Helper text shows the earmark start date. Minimum = start date (`[EXISTING]` rule `after_or_equal:date_needed`). Quick picks: *End of month*, *End of quarter*, *End of fiscal year (Dec 31)*. `[UX]`

**Legal basis, Responsibility center** — combobox with free text, suggesting previously used values (frequency-ranked). Responsibility center also suggests the PR's department name first. `[UX]`/`[NEW]` (derived data)

**Programs/Projects/Activities** — auto-growing textarea, counter `n / 1000`. `[UX]`

**Title on earmark** — removed. The procurement type is what prints before the PR number. `[UX]`

**Remarks** — textarea prefilled with saved remarks if any (U-19); **[Use PR purpose]** text button (single, labelled; replaces both copy buttons, U-11); if the field already has text, it asks "Replace current remarks?" with inline Undo. Counter `n / 2000`. Required; whitespace-only rejected inline. Helper: "Shown to the CEO and printed on the earmark." `[UX]`

**Right rail cards**

| Card | Content | Tag |
|---|---|---|
| Reconciliation | OOE sum · Approved total · status line (✓ match / ⚠ differs by ₱x / ⓘ no line amounts — approved total prints on the first line) · PR estimated total · Difference vs PR. All values `aria-live`. | `[NEW]` (display only) |
| Department budget | FY = PR `created_at` year (existing rule). Allocated, Committed (utilized + reserved), Available, utilization bar with text percentage. Note: "This PR's amount (₱x) is already included in Committed." If no budget row exists: "No FY 2026 allocation recorded for this department." If approved total > PR total and the excess > Available: amber warning (non-blocking). | `[NEW]` read-only, uses `DepartmentBudget` |
| Request | Purpose (with copy), requester, department, PR created date, items count → opens **Items sheet** (the existing lot/child table, read-only), attachments → list with open/download, Activity → timeline sheet. | `[UX]` |
| Document preview | Compact rendering of the earmark text (A6–B27) from the **current form values** via the preview endpoint, debounced 600 ms. **Expand** opens a full-width `Dialog` with a paper-like rendering. Earmark no. shows "(assigned on approval)" until minted. | `[NEW]` |

**Sticky action bar** (bottom, full width, `h-16`, top border, background blur):

| Control | Behaviour | Tag |
|---|---|---|
| Status text | "No changes", "● Unsaved changes", "Saving…", "Draft saved 10:42", "Couldn't save draft — Retry". | `[UX]` |
| Defer… | Secondary destructive (outline red). Opens Defer dialog. | `[UX]` |
| Save draft | Saves earmark fields without changing status (`Ctrl/⌘+S`). | `[NEW]` LC-9 |
| Preview ▾ | *Open preview* (dialog) · *Download draft .xlsx* (uses current form values, watermark "DRAFT — NOT AN APPROVED EARMARK", no number minted). | `[NEW]` / `[LOGIC-CHANGE]` LC-2 |
| Approve & send to CEO → | Primary. Disabled with a tooltip listing blockers while required fields are invalid. Opens Approve dialog. `Ctrl/⌘+Enter`. | `[UX]` |

#### Dialogs

```text
┌ Approve earmark and send to CEO ───────────────────────────────┐
│ PR-1026-0031 · College of Engineering                           │
│                                                                 │
│ Approved total            ₱48,200.00   (2 expenditure lines)    │
│ Fund                      Regular Agency Fund – General … (01)  │
│ Valid                     19 Nov 2026 – 31 Dec 2026             │
│ Earmark number            assigned now (next: EM-1126-00xx)     │
│                                                                 │
│ What happens next                                               │
│ • Status changes to CEO Approval                                │
│ • The CEO and the requester are emailed                         │
│ • You can still amend the earmark later                         │
│                                                                 │
│ [ ] Totals differ by ₱1,000.00 — approve anyway   (only if ⚠)  │
│                                                                 │
│                          [Cancel]   [Approve & send]            │
└─────────────────────────────────────────────────────────────────┘
```

The "next number" is informational only and labelled as such; the real number is assigned in the transaction.

```text
┌ Defer this purchase request? ──────────────────────────────────┐
│ The requester is notified and the department's reserved budget │
│ (₱48,200.00) is released. This cannot be undone here.          │
│                                                                 │
│ Reason for deferral*                                            │
│ [                                                         ]     │
│ At least 10 characters · 0 / 10                                 │
│                                                                 │
│ Additional remarks (optional)                                   │
│ [                                                         ]     │
│                                                                 │
│                              [Cancel]   [Defer request]         │
└─────────────────────────────────────────────────────────────────┘
```

- `Defer request` stays disabled until the trimmed reason has ≥ 10 characters; the counter changes from muted to success colour (with a ✓ icon, not colour alone). Replaces the after-the-fact modal (U-07). `[UX]`
- Uses shadcn `AlertDialog` (focus trapped, `Esc` cancels, initial focus on the reason). `[UX]`
- The released-budget amount uses `calculateTotalCost()` (what the observer actually releases). `[NEW]` display only.

#### User flow

```mermaid
flowchart TD
    S(["Open from queue"]) --> L{"PR still in<br/>budget_office_review?"}
    L -- No --> R1["Redirect to queue<br/>toast: Already handled by …"]
    L -- Yes --> F["Workspace loads<br/>saved values or draft"]
    F --> E["Edit sections ①–④"]
    E --> V{"Client checks pass?"}
    V -- No --> E
    E -->|Ctrl+S| SD["Save draft"] --> E
    E --> PV["Preview or download draft"] --> E
    V -- Yes --> AP["Approve dialog"]
    AP -->|Cancel| E
    AP -->|Approve| SV{"Server validation<br/>+ status lock"}
    SV -- 422 --> ER["Inline errors + error summary<br/>focus first error"] --> E
    SV -- 409 status changed --> R1
    SV -- 200 --> DONE["Redirect to queue<br/>toast with earmark no.<br/>Export link in toast"]
    E --> DF["Defer dialog"] -->|Defer| DS{"Server"}
    DS -- 200 --> DONE2["Redirect to queue<br/>toast: Deferred"]
    DS -- 422 --> DF
```

#### States

| State | Behaviour |
|---|---|
| Initial load | Server-rendered via Inertia; no spinner. Department budget and code suggestions are **deferred props** (Inertia `Deferred`) with skeleton rows in their cards. |
| Saving draft | Status text "Saving…"; buttons stay enabled; draft saves are serialized (last one wins). |
| Submitting approve/defer | Dialog button shows spinner and "Approving…"; all inputs `disabled`; double submit prevented by `form.processing`. |
| Validation error (422) | Inline message under each field; **error summary** banner at the top of the form ("3 problems need attention", each a link that focuses the field); section chips show counts; focus moves to the summary. Dialog closes. |
| Stale record (409) | PR left `budget_office_review` (another officer acted, or Supply/CEO changed it): toast "This request was already {approved/deferred} by {name} at {time}." and redirect to queue. Unsaved input is discarded with that message. |
| Template missing / export error | Preview card shows "The earmark template is missing on the server. Contact the system administrator." Approve is **not** blocked (approval does not need the template). |
| Network failure on draft | Status text "Couldn't save draft — Retry"; unsaved guard stays on. |
| Success | Redirect to the queue with a toast: "EM-1126-0042 approved and sent to the CEO. **Download earmark**". |
| Empty department budget | See right rail table. |
| Long values | Inputs never truncate; preview wraps; counters warn at 90 % of the limit. |

#### Unsaved-changes protection `[UX]`

- `isDirty` from Inertia `useForm`.
- In-app navigation: `router.on('before', …)` shows a shadcn `AlertDialog` ("Leave without saving? Your changes to this earmark will be lost." — **Stay** / **Save draft and leave** / **Leave**).
- Browser close/reload: `beforeunload` while dirty.
- Disabled after a successful approve/defer/draft save.

### 8.6 Screen 2b — Earmark Workspace (amend mode)

Same component and layout, different mode. Differences:

| Aspect | Amend mode | Tag |
|---|---|---|
| Header | "Earmark EM-1126-0042" with status badge of the PR and "Approved {date} by {name}". Amber notice: "Changes are logged. The request's workflow status is not affected." | `[EXISTING]` meaning, `[UX]` presentation |
| Editable fields | Exactly FR-A4 (OOE, fund cluster, fund details, legal basis, valid until, programs/activities, responsibility center, remarks). Procurement type and approved total are read-only text. | `[EXISTING]` |
| Approved total | Read-only; shows the value that will result from the OOE sum (FR-A8 rule) with a note "Updates from the line total when lines change." | `[EXISTING]` |
| Reason for amendment | New required field, **not printed**, stored in the activity log only. Remarks field keeps its meaning (printed remarks). | `[LOGIC-CHANGE]` LC-4 |
| Changes panel | Before saving, the action bar shows "3 fields changed · Review changes". *Review changes* opens a side sheet with a field-by-field before/after list; OOE shown as a line table with added (+), removed (−), changed (~) markers and text labels, not colour alone. | `[UX]` |
| Save | **Save amendment** (primary). Confirmation is the review-changes sheet itself. | `[UX]` |
| History | Tab in the right rail ("History · 4"): entries newest first, structured diff (same renderer as the changes panel), author, timestamp, reason. Paginated with Inertia partial reload (`only: ['amendments']`). | `[UX]` |
| Not amendable | If the PR is `rejected` or `cancelled`: read-only workspace with banner "This request was {deferred/cancelled}. Its earmark can't be amended." | `[LOGIC-CHANGE]` LC-5 |
| No changes | Save disabled while not dirty (replaces the "No changes detected." round trip). Server still returns that message if reached. | `[UX]` |

### 8.7 Responsive behaviour

| Breakpoint | Layout |
|---|---|
| ≥ 1280 px | Two columns (form + 360-px sticky rail). |
| 1024–1279 px | Two columns with 320-px rail; preview card collapsed to a "Preview" button. |
| 768–1023 px | One column. Rail becomes a **Summary bar** under the header (OOE total · Approved · ✓/⚠) that opens a right `Sheet` with all rail cards. |
| < 768 px | One column; OOE grid turns into stacked line cards (Code / Description / Amount with visible labels) with a running total footer; sticky action bar shows **Approve** and an overflow menu (Defer, Save draft, Preview). Queue table turns into a card list (PR #, age, department, amount, purpose two lines). Side padding 16 px; no horizontal scroll. |

The module is desktop-first; mobile supports **reviewing, approving and deferring** comfortably and **editing** OOE acceptably.

### 8.8 Accessibility requirements `[UX]`

- WCAG 2.2 AA contrast for all text, including amber/red states, in light and dark themes.
- Every input has a visible `<Label htmlFor>`; grid cells have `aria-label` like "Line 2 amount".
- Icon-only buttons have `aria-label` (remove line, copy purpose, row menu).
- Tabs use shadcn `Tabs` (Radix roles `tablist`/`tab`/`tabpanel`, arrow-key navigation).
- Error summary is a `role="alert"` region with links to fields; fields use `aria-invalid` and `aria-describedby` pointing to the error text.
- Totals and reconciliation status: `aria-live="polite"`; never rely on colour only (icon + text).
- Dialogs: Radix focus trap, labelled title and description, `Esc` closes non-destructive dialogs, focus returns to the trigger.
- Keyboard shortcuts are listed in a `?` help popover and never override typing inside text inputs (except `Ctrl/⌘+S`, `Ctrl/⌘+Enter`).
- Amounts: format with `Intl.NumberFormat('en-PH', { minimumFractionDigits: 2 })`; screen readers get "₱48,200.00".
- Respect `prefers-reduced-motion` (no row-insert animations).

### 8.9 Copy guidelines `[UX]`

- Use "Defer" (not "Reject") everywhere in Budget UI; status label "Deferred" (`[EXISTING]` convention).
- Describe outcomes, not cells: "Printed as the fund on the earmark", not "Maps to B10".
- Buttons are verbs with objects: "Approve & send to CEO", "Defer request", "Save amendment".
- Toasts name the record: "EM-1126-0042 approved and sent to the CEO."
- Dates in UI: `19 Nov 2026`; in the document keep `November 19, 2026` (`[EXISTING]` format `F j, Y`).

---

## 9. Technical implementation

### 9.1 Routes and HTTP contract

Keep incumbent route **names** (rebuild rule: names frozen). Use Wayfinder for typed route helpers.

| Method | URI | Name | Purpose | Tag |
|---|---|---|---|---|
| GET | `/budget/purchase-requests` | `budget.purchase-requests.index` | Queue (`?tab=pending\|earmarked&search=&department=&status=&sort=&dir=&page=&per_page=`) | `[EXISTING]` + `[UX]` params |
| GET | `/budget/purchase-requests/{pr}/edit` | `budget.purchase-requests.edit` | Workspace, review mode | `[EXISTING]` |
| PUT | `/budget/purchase-requests/{pr}` | `budget.purchase-requests.update` | Approve | `[EXISTING]` |
| POST | `/budget/purchase-requests/{pr}/reject` | `budget.purchase-requests.reject` | Defer | `[EXISTING]` |
| GET | `/budget/purchase-requests/{pr}/export-earmark` | `budget.purchase-requests.export-earmark` | Download .xlsx | `[EXISTING]`; side effect changes under LC-2 |
| GET | `/budget/purchase-requests/{pr}/amend` | `budget.purchase-requests.amend` | Workspace, amend mode | `[EXISTING]` |
| PATCH | `/budget/purchase-requests/{pr}/amend-earmark` | `budget.purchase-requests.amend-earmark` | Save amendment | `[EXISTING]` |
| PATCH | `/budget/purchase-requests/{pr}/draft` | `budget.purchase-requests.draft` | Save draft (no status change) | `[NEW]` LC-9 |
| POST | `/budget/purchase-requests/{pr}/earmark-preview` | `budget.purchase-requests.earmark-preview` | JSON cell map from posted (unsaved) values; no writes | `[NEW]` |
| POST | `/budget/purchase-requests/{pr}/earmark-draft-export` | `budget.purchase-requests.earmark-draft-export` | .xlsx from posted values, watermarked, no number minted | `[NEW]` LC-2 |

Preview/draft-export use POST because they carry a form body; they must not write.

### 9.2 Server structure

```
app/
  Http/Controllers/Budget/EarmarkQueueController.php      index
  Http/Controllers/Budget/EarmarkReviewController.php     edit, update(approve), reject, draft
  Http/Controllers/Budget/EarmarkAmendmentController.php  show, update
  Http/Controllers/Budget/EarmarkDocumentController.php   export, preview, draftExport
  Http/Requests/Budget/ApproveEarmarkRequest.php          (= BudgetEarmarkRequest rules, see 9.5)
  Http/Requests/Budget/DeferEarmarkRequest.php            (moves inline rules)
  Http/Requests/Budget/AmendEarmarkRequest.php            (moves inline rules)
  Http/Requests/Budget/SaveEarmarkDraftRequest.php        (all fields nullable)
  Actions/Earmark/ApproveEarmark.php                      transaction, lock, mint, save, route, notify
  Actions/Earmark/DeferEarmark.php
  Actions/Earmark/AmendEarmark.php                        diff + log (logic from controller :286-392)
  Support/Earmark/ObjectOfExpenditureNormalizer.php       one copy of normalization (§4.8)
  Support/Earmark/FundingSource.php                       labels, presets, format (wraps model statics)
  Services/EarmarkDocument/EarmarkCellMap.php             pure: PR (or DTO) → array<cell, value>
  Services/EarmarkDocument/EarmarkExportService.php       template + cell map → xlsx
  Http/Resources/Budget/EarmarkWorkspaceResource.php      props for the page
  Policies/EarmarkPolicy.php
```

Rules:

- Controllers stay thin; each action class is the single place for its side effects (testable without HTTP).
- `ObjectOfExpenditureNormalizer` and `FundingSource` replace the two duplicated controller closures and the Blade/Alpine copies. The client receives `fundClusters` and `fundDetailPresets` as props.
- `EarmarkCellMap` returns the exact strings written today (§6.1) so existing export tests keep passing, then feeds both the `.xlsx` writer and the preview JSON.

### 9.3 Inertia page props (TypeScript)

```ts
// resources/js/types/earmark.ts
export type Money = string; // decimal string, 2 dp, e.g. "48200.00" — never a JS float on the wire

export type FundClusterCode = '01' | '05' | '06' | '07';

export type ProcurementType =
  | 'supplies_materials'
  | 'equipment'
  | 'infrastructure'
  | 'services'
  | 'consulting_services';

export type PrStatus =
  | 'budget_office_review' | 'ceo_approval' | 'bac_evaluation' | 'bac_approved'
  | 'partial_po_generation' | 'po_generation' | 'po_approved' | 'supplier_processing'
  | 'delivered' | 'completed' | 'rejected' | 'cancelled' | 'returned_by_supply'
  | 'supply_office_review' | 'submitted' | 'draft';

export interface ObjectOfExpenditureRow {
  key: string;              // client-only stable id (crypto.randomUUID), stripped before submit
  code: string | null;      // ≤ 50
  description: string | null; // ≤ 255
  amount: Money | null;     // ≥ 0
}

export interface EarmarkFormData {
  approved_budget_total: Money;
  date_needed: string;                 // Y-m-d (see LC-1)
  earmark_date_to: string | null;      // Y-m-d
  fund_cluster_code: FundClusterCode | null;
  fund_details: string | null;
  procurement_type: string | null;    // free text, printed in capitals
  legal_basis: string | null;
  earmark_programs_activities: string | null;
  earmark_responsibility_center: string | null;
  earmark_object_expenditures: ObjectOfExpenditureRow[];
  remarks: string;
}

export interface AmendEarmarkFormData extends Pick<EarmarkFormData,
  'fund_cluster_code' | 'fund_details' | 'legal_basis' | 'earmark_programs_activities' |
  'earmark_responsibility_center' | 'earmark_date_to' | 'earmark_object_expenditures'> {
  remarks: string | null;
  amendment_reason?: string;           // LC-4
}

export interface DeferFormData { rejection_reason: string; remarks: string | null; }

export interface PrItemRow {
  id: number;
  kind: 'item' | 'lot' | 'lot_child';
  name: string;
  unit: string | null;
  quantity: number;
  unit_cost: Money | null;
  total_cost: Money | null;
  children?: PrItemRow[];
}

export interface DepartmentBudgetSnapshot {
  fiscal_year: number;
  exists: boolean;
  allocated: Money;
  utilized: Money;
  reserved: Money;
  committed: Money;
  available: Money;
  utilization_percent: number;
  this_pr_reserved_amount: Money;      // calculateTotalCost()
}

export interface EarmarkWorkspaceProps {
  mode: 'review' | 'amend';
  purchaseRequest: {
    id: number;
    pr_number: string;
    earmark_id: string | null;
    status: PrStatus;
    status_updated_at: string;
    created_at: string;
    purpose: string;
    estimated_total: Money;            // current DB value
    items_total: Money;                // calculateTotalCost()
    requester: { id: number; name: string } | null;
    department: { id: number; name: string } | null;
    items: PrItemRow[];
    attachments: { id: number; name: string; url: string }[];
  };
  form: EarmarkFormData;               // initial values (saved or draft)
  options: {
    fundClusters: { code: FundClusterCode; label: string }[];
    fundDetailPresets: Record<FundClusterCode, string[]>;
    procurementTypes: { value: ProcurementType; label: string }[];
    earmarkStartDate: string;          // Y-m-d
  };
  suggestions?: {                      // Inertia deferred prop
    codes: { code: string; description: string | null; uses: number }[];
    legalBases: string[];
    responsibilityCenters: string[];
    fundDetails: Record<FundClusterCode, string[]>;
  };
  departmentBudget?: DepartmentBudgetSnapshot; // Inertia deferred prop
  approval: { approved_at: string; approved_by: string } | null; // amend mode
  amendments?: Paginated<AmendmentEntry>;      // amend mode, partial reload
  can: { approve: boolean; defer: boolean; amend: boolean; export: boolean; saveDraft: boolean };
}

export interface AmendmentEntry {
  id: number;
  created_at: string;
  user: string | null;
  reason: string | null;
  changes: Array<
    | { field: string; label: string; type: 'scalar'; old: string | null; new: string | null }
    | { field: 'earmark_object_expenditures'; label: string; type: 'lines';
        old: ObjectOfExpenditureRow[]; new: ObjectOfExpenditureRow[] }
  >;
}

export interface EarmarkPreview {               // response of earmark-preview
  cells: Record<string, string | number | null>; // e.g. { A6: 'EARMARK NO. …', B10: '…', A19: '…', C19: 30000 }
  lines: { label: string; amount: number | null }[];
  warnings: string[];                            // e.g. "Approved total prints on the first line"
}
```

Server side, build these props in `EarmarkWorkspaceResource` with explicit `select`/eager loads (`items.lotChildren`, `requester:id,name`, `department:id,name`, `documents`). Money values are formatted with `number_format($v, 2, '.', '')`.

### 9.4 React component architecture

```
resources/js/pages/budget/earmarks/
  index.tsx                         EarmarkQueuePage
  workspace.tsx                     EarmarkWorkspacePage (mode: review | amend)

resources/js/components/earmark/
  earmark-queue-table.tsx           TanStack Table, server-driven sort/filter/paginate
  queue-filters.tsx
  workspace-header.tsx
  sections/funding-section.tsx
  sections/object-of-expenditures-section.tsx
  sections/earmark-details-section.tsx
  sections/decision-section.tsx
  ooe-grid/ooe-grid.tsx             keyboard model, row ops
  ooe-grid/ooe-code-combobox.tsx
  rail/reconciliation-card.tsx
  rail/department-budget-card.tsx
  rail/request-card.tsx
  rail/document-preview-card.tsx
  rail/history-panel.tsx            amend mode
  dialogs/approve-dialog.tsx
  dialogs/defer-dialog.tsx
  dialogs/review-changes-sheet.tsx  amend mode
  dialogs/leave-guard-dialog.tsx
  action-bar.tsx
  error-summary.tsx
  diff/amendment-diff.tsx           shared by history + review-changes

resources/js/components/ui-shared/  (reusable across modules)
  money-input.tsx                   string-in/string-out, en-PH formatting
  money.tsx                         display component
  free-text-combobox.tsx            shadcn Command + Popover, allows custom value
  status-badge.tsx                  PR status → label/colour/icon (one map for the app)
  section-card.tsx                  heading + completion chip
  sticky-action-bar.tsx

resources/js/hooks/
  use-unsaved-changes-guard.ts      router.on('before') + beforeunload
  use-earmark-preview.ts            debounced POST, abortable
  use-draft-autosave.ts             optional (Q-8)

resources/js/lib/earmark/
  funding-source.ts                 mirror of FundingSource::format (display only)
  ooe.ts                            normalize(), sum() in centavos
  money.ts                          parse/format/toCentavos/fromCentavos
  schema.ts                         Zod mirror of ApproveEarmarkRequest
```

**Shared vs local:** `money-input`, `free-text-combobox`, `status-badge`, `sticky-action-bar`, `section-card`, `use-unsaved-changes-guard` are general and should live in shared folders for reuse by CEO, BAC and PO modules.

### 9.5 Form, state, and validation

- **Data layer:** Inertia `useForm<EarmarkFormData>` (toolchain default). No React Hook Form, no TanStack Query.
- **Live validation:** Laravel **Precognition** (`useForm` from `laravel-precognition-react-inertia`) on field blur for server-backed rules; **Zod** mirror (`schema.ts`) for instant keystroke checks (lengths, numeric format, required). The Form Request is the source of truth; Zod may only be stricter in *presentation*, never in *rules*.
- **Derived state** (no `useState` duplication): `ooeTotal`, `reconciliation`, `fundingSourcePreview`, `sectionStatus` are computed with `useMemo` from `form.data`.
- **Row keys:** client-generated `key` per OOE row for stable React keys and focus; removed by `form.transform()` before submit.
- **Submit:** `form.put(update.url(pr), { preserveScroll: true, onError: focusErrorSummary })`. Field errors for rows come back as `earmark_object_expenditures.1.amount` and are mapped to the cell.
- **Draft:** `router.patch(draft.url(pr), data, { preserveState: true, preserveScroll: true, only: ['form'] })`, debounced if autosave is enabled.

Server validation — **parity rules** (`ApproveEarmarkRequest`) are the current `BudgetEarmarkRequest` rules plus the whitespace check moved into the request (`prepareForValidation` trims remarks, so `required` catches blanks). Messages: keep the existing custom messages; add messages for every OOE rule ("Line :position: amount must be a number of 0 or more.").

Additional server rules **only if approved**:

| Rule | LC |
|---|---|
| `legal_basis` `max:255` (or migrate column to `text`) | LC-8 |
| `approved_budget_total` `gt:0` | LC-3 |
| When any OOE amount is present: `approved_budget_total` must equal OOE sum (compare in centavos) | LC-3 |
| Amend: `earmark_date_to` `after_or_equal` the earmark date | LC-6 |
| Amend: `amendment_reason` `required|string|min:5|max:1000` | LC-4 |

### 9.6 Authorization

```php
// app/Policies/EarmarkPolicy.php (abilities on PurchaseRequest)
review(User $u, PurchaseRequest $pr): bool   // role Budget Office && status === 'budget_office_review'
approve(...) / defer(...) / saveDraft(...)   // same as review
amend(User $u, PurchaseRequest $pr): bool    // role Budget Office && earmark_id && status !== 'budget_office_review'
                                             //   && (LC-5) status not in ['rejected','cancelled']
export(User $u, PurchaseRequest $pr): bool   // role Budget Office && (status === 'budget_office_review' || earmark_id)
```

- Controllers call `$this->authorize()`; status failures keep the incumbent HTTP codes (403 for status, 404 for missing earmark) so tests port 1:1. Map a status mismatch on **write** actions to **409 Conflict** with a flash message (`[UX]`; the test for 403 on GET pages stays).
- Pass `can` flags to the page from the same policy so buttons match the server.

### 9.7 Financial integrity

1. **Money never travels as a float.** Props and requests use 2-dp decimal strings. The client converts to integer centavos for sums and comparisons (`toCentavos('48,200.50') === 4820050`) and back to strings for display.
2. **The server recomputes everything it stores**: `funding_source`, OOE normalization, OOE sum (when LC-3 applies), `earmark_id`. Client values for these are ignored.
3. Server sums in centavos too: `(int) round(((float) $amount) * 100)` per row after validating `numeric` and at most 2 decimal places (add `decimal:0,2` rule — `[LOGIC-CHANGE]` LC-3, because 3-dp input is accepted today).
4. **Approve transaction** (`ApproveEarmark`):
   ```php
   DB::transaction(function () use ($pr, $data, $user) {
       $pr = PurchaseRequest::whereKey($pr->id)->lockForUpdate()->firstOrFail();
       if ($pr->status !== 'budget_office_review') { throw new EarmarkStateConflict($pr); }
       $pr->earmark_id ??= EarmarkNumber::next();   // retry loop on unique violation, as export does today
       // assign fields, recompute funding_source, normalize OOE
       $pr->status = 'ceo_approval'; $pr->status_updated_at = now(); $pr->save();
       // close the existing pending approval row (keep its assigned_at; LC-7)
       // activity: earmark snapshot (LC-10)
   });
   // after commit: WorkflowRouter::createPendingForRole(...), requester notification
   ```
   Notifications are dispatched **after commit** (`afterCommit()` on the notification or `DB::afterCommit`) so mail never goes out for a rolled-back approval.
5. **Earmark number:** keep `EM-MMYY-####` and month reset (`[EXISTING]`). Move generation into `EarmarkNumber::next()` used by approve and export, with the same 5-attempt retry. On PostgreSQL, an advisory lock (`pg_advisory_xact_lock`) inside the transaction is an acceptable alternative to retries.
6. **Department budget:** this module does **not** change reservations (`[EXISTING]`). Whether the reservation should follow the approved total is Q-4.

### 9.8 Auditability

| Event | Incumbent | Rebuild |
|---|---|---|
| Approve | `status_changed` + `notes_added` (observer) | Keep both `[EXISTING]`. Add `earmark_approved` activity with a full earmark snapshot in `new_value` `[LOGIC-CHANGE]` LC-10 (enum migration). |
| Defer | `status_changed` + `rejected` | Keep `[EXISTING]`. |
| Amend | `earmark_amended` old/new | Keep `[EXISTING]`; also log `estimated_total` when it re-syncs (currently silent, FR-A8) and `amendment_reason` (LC-4). |
| Number minted by export | not logged | Log `earmark_number_reserved` if LC-2 is **not** approved; otherwise unnecessary (minting only on approve). |
| Draft save | — | No activity row (drafts are working state); store `earmark_draft_saved_at`/`_by` if Q-8 needs it. |
| Export downloaded | not logged | Optional `earmark_exported` (Q-9). |
| Workflow approvals | fake timing | Real timing (LC-7). |

The observer must keep running. Use the activity logger service, not ad-hoc inserts.

### 9.9 Performance

- Queue: one paginated query per tab with `with(['requester:id,name','department:id,name'])`; only the active tab's data is loaded (`only: ['pending']` / `['earmarked']` on tab switch); counts via a single `selectRaw` grouped query. Indexes: the incumbent has `(status, created_at)` but not `(status, status_updated_at)`; add the latter in the rebuild for the age sort (Q-12). Supply `activate` sets `status_updated_at` (`SupplyPurchaseRequestController.php:172`), so it is a reliable "entered Budget" timestamp. Trigram/`ILIKE` index only if search is slow.
- Workspace: deferred props for `suggestions` and `departmentBudget` so first paint does not wait on aggregate queries. Suggestions: one query over `earmark_object_expenditures` (`jsonb_array_elements` on PostgreSQL) limited to the top 200 codes, cached 10 minutes per user role (`Cache::remember`, invalidated on approve/amend).
- Preview: debounced 600 ms, request aborted on new input (`AbortController`), computed in memory (no spreadsheet I/O).
- History: Inertia partial reload `only: ['amendments']`.

### 9.10 Testing and acceptance criteria

#### PHPUnit — port all 23 existing tests (`tests/Feature/BudgetEarmarkExportTest.php`)

| Existing test | Rebuild equivalent |
|---|---|
| `test_budget_officer_can_view_index_with_pending_and_earmarked_tabs` | Inertia assert component `budget/earmarks/index`, props contain both lists |
| `test_budget_officer_can_view_earmark_review_form` | Inertia assert `mode=review`, items include lot header + child + standalone |
| `test_budget_earmark_edit_closes_approve_form_before_deferral_form` | Replace with Vitest: defer fields are not part of the approve form state |
| `test_budget_officer_can_approve_earmark_with_new_fields` | Same assertions on DB state |
| `test_earmark_export_writes_dated_printed_and_pr_info_cells` | Keep as is, plus unit test on `EarmarkCellMap` |
| `test_earmark_approval_fails_without_required_remarks` / `…_without_approved_budget` | Same |
| `test_budget_officer_can_export_earmark_excel` | Same |
| `test_preview_export_on_budget_office_review_reserves_earmark_id` | Same unless LC-2 approved; then invert |
| `test_cannot_export_pr_that_is_not_in_review_and_has_no_earmark_id` | Same (404) |
| amend tests (view, 404, fields, activity log, no changes, ceo_approval, bac_evaluation, blocked in review, 404) | Same |
| `test_object_of_expenditures_written_to_excel_rows` | Same |
| `test_non_budget_officer_cannot_access_earmark_index` | Same (403) |
| `test_budget_officer_can_defer_a_purchase_request` / `test_deferral_fails_with_short_reason` | Same |

#### PHPUnit — new tests (parity behaviour not covered today)

- Approve creates pending `ceo_initial_approval` for the first Executive Officer and queues `PurchaseRequestActionRequired`; queues `PurchaseRequestStatusUpdated` to the requester (`Notification::fake()`).
- Approve sets `funding_source` per all four clusters, with and without details, and strips a trailing `(NN)` from details.
- OOE normalization: fully empty rows dropped; `[]` stored as `null`; trimming.
- `earmark_date_to` before `date_needed` → 422 with the custom message.
- Whitespace-only remarks → 422.
- Approve/defer/edit on a PR not in review → 403 (GET) / 409 (write, rebuild).
- Defer releases the department reservation (observer) and logs `rejected`.
- Amend re-syncs `estimated_total` from OOE sum only when the sum > 0.
- Earmark ID: first of month = `-0001`; sequence increments; unique retry path (simulate collision).
- Concurrency: second approve after the first commits → 409, no second approval row.
- Policy unit tests for every ability × status.
- Preview endpoint performs **no writes** (assert `earmark_id` still null, no activities).

#### Front end (Vitest + React Testing Library)

- `money.ts`: parse/format/centavo round-trips (`'0.1' + '0.2' === '0.30'`).
- OOE grid: add/remove/reorder, keyboard `Enter` adds row, running total, error mapping for `earmark_object_expenditures.1.amount`.
- Reconciliation card states (match / differ / no amounts).
- Defer dialog: button disabled under 10 trimmed characters.
- Unsaved guard fires on navigation when dirty, not after success.
- Funding source mirror equals server output for a shared fixture table (same fixtures used in PHP test).

#### Playwright (one journey, per `17-toolchain.md`)

Supply activates → Budget opens oldest pending → fills fund, two OOE lines, details, remarks → approve dialog → queue toast shows earmark number → CEO sees "Budget Office Remarks".

#### Acceptance criteria (done when)

- [ ] All 23 ported tests and the new parity tests pass.
- [ ] Every `[EXISTING]` rule in §4 holds unless a listed LC was approved and its tests updated.
- [ ] Queue shows oldest pending first, keeps tab/search/page in the URL, and the Earmarked tab defaults to active earmarks.
- [ ] Workspace shows OOE total, approved total and PR total at all times on ≥ 1024 px, and reconciliation state is announced to screen readers.
- [ ] Approve and Defer each require an explicit dialog confirmation; neither can be double-submitted.
- [ ] Leaving a dirty workspace prompts; a successful action does not.
- [ ] Preview content equals the exported file's cell values for the same input (shared `EarmarkCellMap` test).
- [ ] Approve runs in one transaction with a row lock; notifications are sent after commit.
- [ ] No `alert()`, no template cell references in UI copy, no icon-only control without an accessible name.
- [ ] Axe (or Lighthouse) reports no serious/critical accessibility issues on both pages in light and dark mode.
- [ ] Layout works at 375 px wide with no horizontal page scroll.

---

## 10. Existing vs proposed

### 10.1 Comparison

| Area | Existing `[EXISTING]` | Proposed | Tag |
|---|---|---|---|
| Queue order | Newest first | Oldest waiting first, age shown | `[UX]` |
| Queue tools | None | Search, department/amount/status filters, sortable columns, URL state | `[UX]` |
| Earmarked list | All statuses mixed | Defaults to active; filter for completed/deferred | `[UX]` |
| Review layout | Single long column | Split panel: form + sticky rail + sticky action bar | `[UX]` |
| Section order | OOE → items → procurement → details → approval | Funding → OOE + total → details → decision | `[UX]` |
| OOE entry | Card per row, repeated labels, bare number inputs | Editable grid, keyboard model, money input, running total | `[UX]` |
| OOE code help | Placeholder only | Suggestions from previously used codes | `[NEW]` |
| Reconciliation | None | Live OOE sum vs approved total vs PR total | `[NEW]` display |
| Approved total rule | Free, independent of OOE (approve) | Must equal OOE sum when lines have amounts; > 0 | `[LOGIC-CHANGE]` LC-3 |
| Department budget | Not shown | Read-only card | `[NEW]` |
| Date handling | "Current Date" posts today into `date_needed`; print date used as "Dated" | Explicit, stored earmark date printed on the document | `[LOGIC-CHANGE]` LC-1 |
| Export during review | Mints number on GET, uses saved data | Draft export from current form values, watermarked, no number | `[LOGIC-CHANGE]` LC-2 |
| Preview | None | Live preview from the same cell map as the export | `[NEW]` |
| Draft | None | Save draft (manual, optional autosave) | `[NEW]` LC-9 |
| Unsaved changes | Lost silently | Guarded | `[UX]` |
| Approve confirmation | None | Summary dialog | `[UX]` |
| Defer | Hidden inline form + after-the-fact modal | Dialog with live 10-char check, states budget release | `[UX]` |
| Remarks vs amendment reason | Same column | Separate required amendment reason (log only) | `[LOGIC-CHANGE]` LC-4 |
| Amend availability | Any status except review (incl. deferred/cancelled) | Excludes deferred/cancelled | `[LOGIC-CHANGE]` LC-5 |
| Amend date rule | No `earmark_date_to` check | Same rule as approve | `[LOGIC-CHANGE]` LC-6 |
| Amend history | Raw JSON diffs | Structured line diff with text markers | `[UX]` |
| Approval timing data | Fake (`subDay`, `1`) | Real `assigned_at` from pending row, computed days | `[LOGIC-CHANGE]` LC-7 |
| Approve atomicity | No transaction, no lock, no retry | Transaction + lock + retry, notifications after commit | `[UX]`-level hardening; behaviour visible only on conflict (409) |
| `legal_basis` length | Rule 500 / column 255 | Align (255 rule or text column) | `[LOGIC-CHANGE]` LC-8 |
| Earmark snapshot in log | None | `earmark_approved` activity with values | `[LOGIC-CHANGE]` LC-10 |
| Template hidden sample rows | Present (hidden) | Removed | `[LOGIC-CHANGE]` LC-11 |
| Authorization | Role middleware + status aborts | Policy (same rules), `can` flags to UI | `[UX]` (same rules) |
| Fund config | 3 copies | One PHP source, sent as props | `[UX]` |

### 10.2 Business-logic changes requiring approval

| ID | Change | Reason | Impact if approved |
|---|---|---|---|
| LC-1 | Stop writing "today" into `date_needed` under the label "Current Date". Store the earmark date explicitly (option A: keep using `date_needed` but label it "Earmark date" and print it in A7 instead of the export date; option B: new nullable `earmark_date` column, leave `date_needed` for its literal meaning). | F-01, F-02 | A7 becomes stable across re-exports; one migration (B) or label + export change (A). Existing test asserting A7 contains "Dated: " still passes; tests asserting today's date in A7 change. |
| LC-2 | Mint the earmark number **only on approve**. During review, export a watermarked draft from current form values. | F-03, F-04, U-20 | No burned numbers; `test_preview_export_on_budget_office_review_reserves_earmark_id` must be inverted. Requires agreement that draft printouts are acceptable without a number. |
| LC-3 | When any OOE line has an amount, approved total must equal the OOE sum (centavo-exact); approved total > 0; amounts limited to 2 dp. Approve and amend use the same rule. | F-05 | Removes the mismatch between certified total and breakdown. Earmarks with a single total and no line amounts keep today's behaviour. |
| LC-4 | Add a required, non-printed **amendment reason** stored in the `earmark_amended` activity; keep `remarks` as printed remarks. | F-06 | Printed remarks stop changing as a side effect of amendments. |
| LC-5 | Block amendments for `rejected` and `cancelled` PRs (read-only view instead). Decide on `completed` (Q-5). | F-07 | Fewer pointless edits; existing amend tests for `ceo_approval`/`bac_evaluation` unaffected. |
| LC-6 | Apply `earmark_date_to ≥ earmark date` on amend too. | F-07 | Consistent validation. |
| LC-7 | Close the existing pending `budget_office_earmarking` row with real `responded_at` and computed `days_to_respond`; keep its `assigned_at`; use step order from `WorkflowRouter::getStepOrder()`. | F-08 | Reports on turnaround become true. Also addresses `15-known-gaps.md` recommended fix 6. |
| LC-8 | Align `legal_basis` max length with the column (255) or migrate to `text`. | F-14 | Prevents PostgreSQL errors. |
| LC-9 | Draft save endpoint that writes earmark-owned columns (all except `estimated_total`, `date_needed`, `status`) while in review. Under LC-3, the approved total in a draft is the OOE sum. | U-13 | No schema change needed for option without metadata; optional `earmark_draft_saved_at/_by` columns for the queue badge. |
| LC-10 | New activity action `earmark_approved` holding the approved values snapshot. | F-10 | Enum migration on `purchase_request_activities.action`. |
| LC-11 | Clean the template: remove hidden sample rows 21–23; optionally add a total row. | §6.1 | Template file change; must be agreed with the Budget Office (form F-BUD-72301). |
| LC-12 | Check seeded permissions (`approve-earmark`, `create-earmark`) instead of / in addition to the role. | §5 | Requires confirming permission assignments in production. |

### 10.3 Unverified requirements and open questions

| ID | Question | Why it matters | Default until answered |
|---|---|---|---|
| Q-1 | Is `date_needed` meant to be the earmark date, or the date the goods are needed? Who reads it downstream? | Drives LC-1 option A vs B. | Keep parity: post today, label it "Earmark date" in the UI. |
| Q-2 | Should the printed earmark show a total line? Does the campus own the template layout? | LC-11. | No total row. |
| Q-3 | Are there official fund-details presets for clusters 05, 06, 07? | Combobox presets. | Only the existing 01 preset + history suggestions. |
| Q-4 | Should the department budget reservation follow the approved total when it differs from the item total? | Budget accuracy; observer currently uses item totals only. | No change. Show the difference in the rail. |
| Q-5 | Can earmarks of `completed` PRs be amended? | LC-5 scope. | Allowed (parity). |
| Q-6 | Is there a service-level target for Budget turnaround (days)? | Age highlight threshold. | 3 working days, configurable. |
| Q-7 | Is there a UACS / chart-of-accounts list the campus wants enforced? | Code combobox could validate instead of suggest. | Suggest only; free text. |
| Q-8 | Autosave or manual draft only? | Network chatter vs safety. | Manual + on-leave prompt. |
| Q-9 | Should exports be logged or stored as `earmark_document` records? | Audit of printed copies. | Not logged (parity) unless LC-2 not approved. |
| Q-10 | Are `purchase_requests.budget_code` and `purchase_request_items.approved_budget` meant to be filled at earmarking? | Unused columns. | Leave untouched. |
| Q-11 | With several Budget Office users, should a PR be assigned/claimed to avoid two officers working on it? | Concurrency; mail goes to the first user only. | No claiming; 409 on conflict. |
| Q-12 | Index on `(status, status_updated_at)` is absent in the migrations (only `(status, created_at)`); was one added directly in production? | Queue sort speed. | Add in rebuild migrations. |
| Q-13 | Should the "STATUS : ACTIVE" text on the earmark change when the PR is deferred/cancelled or the earmark expires? | Document correctness. | Static (parity). |
| Q-14 | Should the earmark number be visible to the requester and CEO in their screens? | Cross-office reference. | CEO/BAC already see it on BAC screens only (parity). |

---

## 11. Appendix — source index

| File | What to read it for |
|---|---|
| `routes/web.php:159-168` | Budget Office routes and middleware |
| `app/Http/Controllers/BudgetEarmarkController.php` | All seven actions (index 23-37, edit 39-50, update 52-139, reject 141-186, export 192-226, showAmend 231-247, amend 252-393) |
| `app/Http/Requests/BudgetEarmarkRequest.php` | Approve rules and messages |
| `app/Services/EarmarkExportService.php` | Cell mapping and OOE row insertion |
| `storage/app/templates/EarmarkTemplate.xlsx` | Template (not in git) |
| `app/Models/PurchaseRequest.php` | Casts 18-29, `calculateTotalCost` 174-179, budget methods 184-218, `generateNextEarmarkId` 224-242, `fundClusterLabel` 443-454, `formatFundingSourceFromFundCluster` 465-485 |
| `app/Models/DepartmentBudget.php` | Budget snapshot for the rail |
| `app/Observers/PurchaseRequestObserver.php` | Activity logging and budget release (71-149) |
| `app/Services/PurchaseRequestActivityLogger.php` | `logStatusChange`, `logNotesAdded`, `logEarmarkAmended` (520-536) |
| `app/Services/WorkflowRouter.php` | Step order map and `createPendingForRole` |
| `app/Http/Controllers/SupplyPurchaseRequestController.php:140-146` | Entry into `budget_office_review` |
| `app/Http/Controllers/PurchaseRequestController.php:111-117` | Fields left for Budget |
| `app/Notifications/PurchaseRequestActionRequired.php`, `PurchaseRequestStatusUpdated.php` | Mail on approve/defer |
| `resources/views/budget/purchase_requests/index.blade.php` | Current queue |
| `resources/views/budget/purchase_requests/edit.blade.php` | Current review page |
| `resources/views/budget/purchase_requests/amend.blade.php` | Current amend page |
| `resources/views/budget/purchase_requests/partials/*.blade.php` | Summary, items, amendment history |
| `resources/views/dashboard/budget.blade.php` | Dashboard card |
| `resources/views/ceo/purchase_requests/show.blade.php:42-47` | How the CEO sees Budget remarks |
| `tests/Feature/BudgetEarmarkExportTest.php` | 23 existing feature tests |
| `database/migrations/*earmark*`, `*pr_title*`, `*fund_cluster*` | Column definitions |
| `docs/rebuild/03, 06, 10, 13, 14, 15, 16, 17` | Workflow, budget, documents, audit, routes, gaps, slice order, toolchain |
