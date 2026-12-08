# Checkpoint 126 report

Status: **PASS** after consolidated CP126-A/CP126-B review and authoritative
final verification. CP126-A visual direction remains approved.

Baseline: `d43fcbf603ea363d4d2107b144b14006545190f7`

## Interrupted-session recovery

Recovery on 2026-12-08 confirmed that `HEAD` remains exactly the CP125 baseline,
the index is empty, and all CP126 implementation/report changes remain unstaged.
The branch is `main` at the same commit as `origin/main` (zero divergence).
No Python, pytest, frontend, or PostgreSQL test process remained active. Docker
Desktop and the Compose database were stopped, so there were no live database
sessions to inherit or interrupt.

The interrupted session had created the CP126-owned temporary directory
`.tmp-tests/cp126-joined-8d6f5c113fc84a49a8fcbdf50be63e65` and a joined-
acceptance export artifact within it. No durable command-result log proves that
the selector run completed, and the report had not recorded a result. That run
is therefore treated as incomplete rather than successful. The artifact is not
speculatively removed; later exact test-owned cleanup may handle it only through
the existing ownership safeguards. No interrupted transaction or cleanup
operation was found in a running process.

After Docker recovery, parsed configuration and live connections independently
confirmed development `second_brain` and test `second_brain_test`, both at
`0018_extraction_reconciliation`, with zero competing sessions. The preserved
Compose container is `143fe60b72c5adc900bba304a88dffbe434e097c408feb3e2a7d9c5fcae0bc4a`
on loopback port 5433 with named volume `second-brain_postgres_data`.

## Implemented experience

CP126-A established the approved modern light/dark workspace, violet accent,
seven-area navigation, action-oriented Home, shared compact panels, persistent
Capture action, responsive layouts, and navigation-only command palette. CP126-B
preserves that work and adds one compact extraction panel to document detail.

The extraction panel presents document ready, provider missing,
configured-but-unverified, generating, local waiting stopped, checking, pending,
completed, and failed states. It exposes accessible **Stop waiting** and
**Check status** actions, displays elapsed local wait time without invented
progress, and keeps provider/model/operation metadata in an advanced disclosure.
Authoritative completion opens `/proposals?run=<exact-run-uuid>`, preserving the
existing explicit proposal review, evidence inspection, approval/rejection, and
separate promotion flow. Authoritative failure alone exposes **Try again**.

## API and reconciliation contract

- Configuration, generation, and reconciliation responses use exact-key runtime
  validation in addition to TypeScript types.
- Generation creates a caller-known UUID before submission and sends it as
  `operation_id`.
- The generation wait is the validated backend `timeout_seconds` plus a documented
  5-second transport/response margin. The generic five-second client timeout is
  unchanged for unrelated APIs.
- Local timeout, intentional user cancellation, safe server codes, and ambiguous
  transport/malformed outcomes are distinct. Local abort never claims remote
  cancellation.
- The frontend maps only the CP125 closed error header values to concise safe
  messages. Unknown response content, exception text, payloads, documents, and
  raw errors are never rendered or persisted.
- Omitted legacy scope sends no `project_id`; explicit Unassigned sends
  `project_id: null`; Project sends the exact UUID.
- Reconciliation starts from exact Source and caller operation UUID. Once the
  first response supplies run identity, every subsequent poll supplies exact run,
  document, provider, model, prompt version, and input hash expectations.
- Polling occurs only after ambiguity, is limited to five status reads at
  one-second intervals, and is fenced by a request generation. Terminal state,
  supersession, scope change, or unmount stops/invalidates the work.
- No ambiguity path calls generation again. Pending identity suppresses new
  provider work. Missing evidence remains pending/unknown rather than fabricated
  failure.
- Reload recovery uses one versioned `sessionStorage` record per exact Source and
  scope. It is
  exact-key validated, scoped, configuration-bound, expires within ten minutes,
  is capped at 20 active records and 2,048 serialized characters per record,
  and contains only Source/document/operation/scope/configuration identity plus
  optional reconciliation identity. It stores no credential, prompt, content,
  proposal, evidence, or raw error. Malformed, expired, substituted, cross-scope,
  or configuration-mismatched records are removed.

## Consolidated review findings and resolutions

The complete uncommitted CP126 diff was reviewed against baseline
`d43fcbf603ea363d4d2107b144b14006545190f7`, CP125 contracts, the V1.8 threat
model, and the review-before-Full workflow.

Confirmed blocking findings were corrected within CP126:

1. Project/Unassigned extraction had component-level scope evidence but no
   reachable authorized UI path because the global document route correctly
   rejects capture-bound Sources. The existing processed-Capture scoped Source
   resolver now exposes the same extraction panel with the exact frozen Capture
   scope. No unscoped Source/document read or backend capability was added.
2. A malformed `scope=project` URL could fall back to legacy scope. Invalid or
   unknown scope syntax now fails closed before configuration or generation.
3. A failed `sessionStorage` write could previously allow provider submission
   without durable caller operation metadata. Generation now stops before the
   request when recovery metadata cannot be persisted. Malformed recovery data
   is removed where storage is accessible. Owned recovery storage is capped and
   prunes expired or malformed records before accepting a new operation.
4. Known server failures entered the ambiguity polling loop. Only local timeout
   or transport/malformed ambiguity now enables bounded polling. Known
   configuration failures terminate without polling; other known server failures
   perform one exact reconciliation read for authoritative terminal evidence.
5. Home context requests relied only on abort behavior. A request-generation
   fence now prevents a delayed old-context Capture or proposal response from
   replacing the current exact context even if a test transport ignores abort.
6. The modern Memories and Proposals Project dropdowns limited filtering to the
   first loaded Project page, reducing the previous exact-UUID capability. Both
   retain modern Project suggestions while accepting any validated exact Project
   UUID, including Projects outside the suggestion page.

No remaining blocking defect was found in route preservation, authority,
Capture revision/scope operations, proposal review/promotion, Settings health,
connector controls, project export/import confirmation, command-palette
navigation-only behavior, focus traps, or responsive shared styling.

Non-blocking follow-ups remain: refine extraction status badge wording, compact
advanced details further on narrow screens, exercise long technical identifiers
in the later installed-browser/bidi checkpoint, and consider extracting the
recovery codec into a dedicated module if it gains another consumer. These do
not justify CP126 scope expansion.

## Acceptance selectors and focused results

Exact executable selectors are in `frontend/src/ExtractionPanel.test.tsx`:

- `CP126-B extraction reliability > V18-01 waits beyond five seconds, creates caller identity first, and refreshes the exact proposal run`
- `CP126-B extraction reliability > V18-02 shows configured-but-unverified separately from missing configuration`
- `CP126-B extraction reliability > V18-04 distinguishes intentional local stop and checks status without duplicate provider work`
- `CP126-B extraction reliability > recovers bounded exact metadata after reload and accepts authoritative completion`
- `CP126-B extraction reliability > preserves exact Project scope and prevents repeated submission clicks`
- `CP126-B extraction reliability > reaches explicit scoped Source extraction without relying on the legacy document route`
- `CP126-B extraction reliability > fails closed for invalid scope and unavailable recovery storage before provider submission`
- `CP126-B extraction reliability > bounds ambiguity polling, carries the discovered identity, and never retries generation`
- `CP126-B extraction reliability > requires authoritative failed reconciliation before exposing explicit retry`
- `CP126-B extraction reliability > uses one exact reconciliation read for a known server failure instead of ambiguity polling`
- `CP126-B extraction reliability > rejects substituted recovery and hostile malformed responses without displaying their content`

The final selector covers V18-03 hostile-error and malformed-response behavior.
Legacy scope is asserted by the V18-01 selector, explicit Unassigned by reload
recovery, and exact Project by the repeated-submission selector.

Focused verification on 2026-12-07 after consolidated-review corrections:

| Check | Result |
|---|---|
| Affected App, Capture, Documents, extraction, Memories and Proposals Vitest | 82 passed in 6 files |
| ESLint | passed |
| TypeScript (`tsc -b --pretty false`) | passed |
| Production Vite build | passed |
| `git diff --check` | passed |

After adding the final recovery-record count/size bound, the directly affected
Extraction/Capture subset also passed 37 tests in 2 files, followed by another
successful TypeScript, ESLint, production-build, and `git diff --check` run.

The most recent complete pre-review frontend run remains 204 passed across 18
files. It was not repeated because the approved workflow requested affected
focused checks only after review corrections. Full remains intentionally unrun.

No live provider request was made. Full verification was intentionally not run
before consolidated review; the resumed final gate is recorded below.

## Changed paths across CP126-A and CP126-B

CP126-A preserved paths:

- `AGENTS.md`
- `docs/ROADMAP.md`
- `docs/V1_8_PERSONAL_ACTION_COMMAND_CENTER_ROADMAP.md`
- `docs/VERIFICATION.md`
- `docs/checkpoint-126-ui-redesign-report.md`
- `frontend/src/App.tsx`, `frontend/src/App.test.tsx`
- `frontend/src/Workspace.tsx`
- `frontend/src/Capture.tsx`, `frontend/src/Capture.test.tsx`
- `frontend/src/ContextHub.test.tsx`
- `frontend/src/ExternalContext.tsx`
- `frontend/src/Memories.tsx`, `frontend/src/Memories.test.tsx`
- `frontend/src/Projects.tsx`, `frontend/src/Projects.test.tsx`
- `frontend/src/Proposals.tsx`, `frontend/src/Proposals.test.tsx`
- `frontend/src/Settings.tsx`, `frontend/src/Settings.test.tsx`
- `frontend/src/Sources.tsx`, `frontend/src/Sources.test.tsx`
- `frontend/src/styles.css`

CP126-B paths:

- `docs/CHECKPOINTS.md`
- `docs/checkpoint-126-report.md`
- `frontend/src/api/client.ts`
- `frontend/src/Documents.tsx`, `frontend/src/Documents.test.tsx`
- `frontend/src/ExtractionPanel.tsx`, `frontend/src/ExtractionPanel.test.tsx`

## Joined acceptance readiness, blockers, and limitations

The frontend is ready to drive the existing CP125 real configuration,
generation, reconciliation, proposal-list, review, and promotion routes with a
deterministic fake provider. The exact joined real-route/PostgreSQL selector set
prepared for fresh CP126 authorization is:

- `tests/integration/test_memory_proposal_generation.py::test_generation_persists_pending_provenance_and_reuses_completed_run`
- `tests/integration/test_memory_proposal_generation.py::test_closed_provider_failure_taxonomy`
- `tests/integration/test_memory_proposal_generation.py::test_unknown_provider_outcome_stays_pending_and_blocks_duplicate_work`
- `tests/integration/test_memory_proposal_generation.py::test_explicit_retry_fences_stale_operation_and_attempt`
- `tests/integration/test_capture_conversion.py::test_proposal_generation_distinguishes_omitted_null_and_project_scope`
- `tests/integration/test_capture_conversion.py::test_extraction_reconciliation_exact_identity_and_scope_substitution_matrix`
- `tests/integration/test_capture_conversion.py::test_reconciliation_before_run_uuid_is_read_only_and_does_not_duplicate_cost`
- `tests/integration/test_v1_7_capture_acceptance.py::test_joined_capture_inbox_conversion_scope_restart_and_reviewed_knowledge`

Together with the exact frontend selectors above, this set covers the real
FastAPI routes, deterministic fake provider, PostgreSQL persistence, exact
legacy/Unassigned/Project scope, pre-run ambiguity, terminal reconciliation,
duplicate-work prevention, reviewed proposal evidence, and promotion. Collection
and execution were pending authorization at the pre-Full handoff; no selector
was conditionally skipped by the CP126 plan.

At the pre-Full handoff, joined real-route/PostgreSQL acceptance had not run
because the prior CP125 destructive-test authorization had expired. The resumed
session received explicit CP126 authorization and completed that gate as
recorded below. The upstream provider incident remains unresolved, provider
verification remains deliberately false, and local cancellation cannot prove
remote cancellation.

## Resumed joined acceptance

The current CP126 authorization superseded the earlier pending-authorization
note. On 2026-12-08 the eight exact backend selectors listed above completed as
**13 passed** (parameterized nodes included), with zero failures, skips, or setup
errors in 27.51 seconds. They used real FastAPI routes, real services, real
PostgreSQL persistence, and deterministic fake providers only. The directly
paired `frontend/src/ExtractionPanel.test.tsx` acceptance completed **11 passed**
in one file. Those eleven selectors are the exact V18-01--V18-04 and joined UI
selectors recorded above: V18-01 long wait/exact identity/no duplicate work;
V18-02 configured-but-unverified; V18-03 hostile/malformed safe projection;
V18-04 local stop versus remote state; reload recovery; exact Project,
Unassigned, and legacy scope; authorized scoped Source reachability; fail-closed
storage/scope validation; bounded ambiguity polling; authoritative retry; and
known-server-failure reconciliation.

This is fake-provider acceptance, not live-provider verification and not an
installed-browser/manual acceptance claim. No live AI provider request was
made. The upstream incident remains unresolved, provider verification remains
false, and local cancellation still does not prove remote cancellation.

Non-blocking future visual improvements: refine the extraction badge vocabulary,
add a more compact small-screen advanced-details layout, and review long UUID
wrapping during the later installed-browser/bidi checkpoints. These do not
justify another broad redesign.

## Manual acceptance checklist

1. Open an extracted document and confirm the configured/unverified distinction.
2. Generate once; confirm the button cannot issue a duplicate request and the
   elapsed wait has no percentage or provider-stage claims.
3. Use **Stop waiting**; confirm the UI says only local waiting stopped.
4. Use **Check status**; confirm pending remains protected and completion opens
   the exact proposal run.
5. Reload during an unresolved operation; confirm recovery offers status checking
   and no new generation action.
6. Reconcile a failed fake-provider run; confirm **Try again** appears only after
   authoritative failure.
7. Review evidence, approve/reject explicitly, and promote separately.

## Final verification and preservation

The authoritative unmodified `scripts/verify.ps1 -Mode Full` completed
successfully on 2026-12-08 for the exact current implementation:

- database verification accepted only parsed and live loopback development
  `second_brain` and test `second_brain_test`;
- `pip check`, Ruff lint, Ruff format over 538 files, and mypy over 218
  application files passed;
- backend pytest completed **1595 passed**, with zero failures, skips, or setup
  errors in 266.16 seconds;
- Alembic current and sole head were `0018_extraction_reconciliation`, and
  Alembic check reported no new upgrade operations;
- frontend ESLint and TypeScript passed;
- frontend Vitest completed **208 passed in 18 files**;
- the production build transformed 111 modules successfully;
- `git diff --check` exited zero with informational line-ending notices only.

The independent established `npm audit --audit-level=high` found **0
vulnerabilities**. No dependency changed during CP126.

The closing read-only preservation audit again verified both databases at exact
revision `0018_extraction_reconciliation` with zero competing sessions.
Development retained exactly the expected one attempt-1 failed extraction with
`invalid_provider_response` and zero extraction-operation rows; CP126 performed
no development migration or data mutation. The original Compose container ID
`143fe60b72c5adc900bba304a88dffbe434e097c408feb3e2a7d9c5fcae0bc4a`
is healthy on `127.0.0.1:5433` with original named volume
`second-brain_postgres_data`. The protected CP125 backup remains ACL-protected,
215,462 bytes, and SHA-256
`e4091c9a3784b367ebe2d0eb295461c68a8322a235d3c1cb9ccc9611bf7d6de6`.
No database, container, volume, or backup was deleted, recreated, restored, or
downgraded, and the completed CP125 migration was not repeated.

## Final repository state

`HEAD` remains baseline `d43fcbf603ea363d4d2107b144b14006545190f7`
on `main`; divergence from `origin/main` is `0 0`; the index is empty. Exact
changed/untracked paths are:

```text
 M AGENTS.md
 M docs/CHECKPOINTS.md
 M docs/ROADMAP.md
 M docs/V1_8_PERSONAL_ACTION_COMMAND_CENTER_ROADMAP.md
 M docs/VERIFICATION.md
 M frontend/src/App.test.tsx
 M frontend/src/App.tsx
 M frontend/src/Capture.test.tsx
 M frontend/src/Capture.tsx
 M frontend/src/ContextHub.test.tsx
 M frontend/src/Documents.test.tsx
 M frontend/src/Documents.tsx
 M frontend/src/ExternalContext.tsx
 M frontend/src/Memories.test.tsx
 M frontend/src/Memories.tsx
 M frontend/src/Projects.test.tsx
 M frontend/src/Projects.tsx
 M frontend/src/Proposals.test.tsx
 M frontend/src/Proposals.tsx
 M frontend/src/Settings.test.tsx
 M frontend/src/Settings.tsx
 M frontend/src/Sources.test.tsx
 M frontend/src/Sources.tsx
 M frontend/src/api/client.ts
 M frontend/src/styles.css
?? docs/checkpoint-126-report.md
?? docs/checkpoint-126-ui-redesign-report.md
?? frontend/src/ExtractionPanel.test.tsx
?? frontend/src/ExtractionPanel.tsx
?? frontend/src/Workspace.tsx
```

Remaining limitations are unchanged: fake-provider acceptance is not live-
provider verification; installed-browser/manual visual acceptance was not
performed; the upstream provider incident remains unresolved; and local stop
cannot prove remote cancellation. The preserved interrupted CP126 temporary
artifact remains untracked and ignored because no completed cleanup evidence
established authority to remove it. These limitations do not block the approved
CP126 scope or final local commit review.

**PASS — CP126 implementation and final verification complete, ready for local
commit review.**
