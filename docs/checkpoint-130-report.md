# CP130 — Controlled Localization, Phases 1–13

Baseline: `6f4707ccd6b5cf0c39cb3286b6725f2195c2435e`.

## Status

**READY — CP130 implementation and the single authorized isolated Full
verification are complete. The 43-path worktree is ready for an explicit local
commit.**

## Final isolated Full verification

The operator-authorized Full run completed successfully once, with exit code
zero. The retained sanitized pytest evidence is
`second-brain-full-pytest-c4a4d54c27214060897b69bb78cb77b7.log` in the Windows
temporary directory. No Full or focused test was rerun during the final
commit-readiness review.

### CI timezone portability correction

The first push-triggered GitHub Actions run, `Second Brain CI` #106 (run
`49739106062`), passed its non-database backend checks but failed the frontend
step because the Hebrew Automation creation test inherited the runner's `UTC`
timezone while asserting the intentionally exact `Asia/Jerusalem` payload. The
production form correctly defaults to the browser/runner timezone and was not
changed. The test now selects `Asia/Jerusalem` through the existing accessible
`IANA timezone` input before preview and submission, preserving the exact
payload assertion and production timezone, validation, DST and request
contracts.

Focused post-correction verification passed: Automations Vitest **1 file, 11
tests**; ESLint; TypeScript; production Vite build with **145 modules
transformed**; and `npm audit --audit-level=high` with **0 vulnerabilities**.
The database Full suite was not rerun.

### Vite security correction after CI #107

The timezone-portable test passed in `Second Brain CI` #107, but the required
dependency audit then failed on critical advisory `GHSA-p4f5-76q4-ffq7`
(`CVE-2026-140097`). The advisory covers Vite `>=8.2.0, <8.2.5`; its documented
8.2-line patch is `8.2.5`, which was not available from the npm registry during
the correction. The smallest available secure 8.2-line release was therefore
selected: the exact Vite pin changed from `8.2.4` to `8.2.6`. It retains the
same Node engine contract and resolves Rolldown `1.2.19`, newer than the
advisory's fixed Rolldown `1.2.17` baseline. No other direct dependency,
production source or CI configuration changed.

The regenerated lockfile records Vite `8.2.6`, Rolldown `1.2.19`, its matching
platform bindings and optional WASM runtime dependencies. Verification from a
clean locked install passed: `npm ci`; focused Automations Vitest **1 file, 11
tests**; complete frontend Vitest **20 files, 250 tests**; ESLint; TypeScript;
production Vite build with **145 modules transformed**; and
`npm audit --audit-level=high` with **0 vulnerabilities**. The backend Full and
isolated PostgreSQL suites were not rerun.

Full results:

- Backend pytest: **1,654 passed, 0 failed, 0 skipped**, with 13 warnings, in
  890.17 seconds.
- Frontend Vitest: **20 files, 250 passed**, zero failures.
- `pip check`, Ruff lint, Ruff format check, mypy, frontend ESLint and
  TypeScript checks: passed.
- Alembic isolated upgrade, `current`, `heads`, and `check`: passed at
  `0018_extraction_reconciliation`; no new upgrade operations were detected.
- Production Vite build: passed, **145 modules transformed**. The existing
  non-fatal chunk-size advisory remains outside CP130 scope.
- `git diff --check`: passed with only existing LF/CRLF conversion warnings.

The run created one uniquely identified PostgreSQL test container and dedicated
volume under the ownership label `org.second-brain.cp127.run`. The verifier
independently revalidated the container ID, label, image, mount, random
loopback-only port, database, role and postmaster start identity before test
operations and cleanup. Cleanup completed successfully: no labeled test
container, volume or isolation manifest remains.

Postflight confirmed that the protected development resource was unchanged:
container `143fe60b72c5adc900bba304a88dffbe434e097c408feb3e2a7d9c5fcae0bc4a`,
database/user `second_brain`, original postmaster start
`2026-12-08 17:54:09.96294+00`, revision
`0018_extraction_reconciliation`, 32 public tables, 168 total rows and row-count
digest `9929938432287044bf6ceb48fdc7befec69ba7c1ebe2704de92f7c806c048e17`.
The existing listener remained on `127.0.0.1:5433`; no listener remained on
8000 or 5173. No existing Docker resource or process was stopped, reused,
deleted or modified.

Final commit-readiness review confirmed `main` at the approved baseline
`6f4707ccd6b5cf0c39cb3286b6725f2195c2435e`, an empty index and exactly **43
changed paths**. The cumulative diff contains only the report and frontend
localization implementations, typed catalogs, logical CSS and regression tests
listed below. It contains no backend, migration, schema, dependency, generated
build output, environment file or secret-bearing artifact. Static review and
the complete regression suite found no authorization, request, API payload,
identifier, provenance or domain behavior change.

## Final cross-route review

The review retained the accepted **24/24 routed-view coverage** and audited the
shared/composed surfaces separately. Every production TSX UI component now
uses the typed catalog except the application bootstrap and the bidi primitive
itself, which render no application-owned copy. The confirmed remaining gap
was the composed `/settings` surface: the Settings dashboard plus its embedded
GitHub Connector Accounts and Calendar Accounts panels still contained English
application copy. Those three components are now localized in EN/HE, including
labels, actions, validation, loading/empty/error states, confirmations, live
announcements and accessible names.

The corrections add **210 Settings keys per language**. A static used/defined
comparison found **210 defined / 210 used**, with no missing or unused Settings
keys. Because both languages are generated from the same typed pair map, key
sets are identical; direct inspection parsed all 210 pairs and found **zero
interpolation-variable mismatches**. The final catalog therefore contains
**1,268 CP130 keys and 1,275 total keys**, including the seven CP129 foundation
keys. Existing English fallback behavior remains unchanged.

Settings now uses locale-aware number and date formatting. User/external
Project names, account identities and diagnostic messages use auto-direction
bidi isolation; UUIDs, revisions, hashes, credential references, repository and
calendar allowlists, lifecycle/provider values and diagnostic identifiers use
explicit LTR isolation. The review also corrected diagnostic `check_id` and
`category` presentation so backend values such as `current_revision` remain
byte-for-byte unchanged instead of being title-cased. No request body, route,
authorization check, operation header, revision fence or domain transition was
changed. React text rendering remains inert and the unsafe-rendering scan found
no HTML/script sink.

Accessibility corrections localize confirmations and status announcements,
retain polite/assertive live regions, preserve existing result focus movement,
and provide localized labels for connector/calendar controls and sync history.
Focused Hebrew coverage verifies RTL document direction, translated Settings
controls, exact technical identifiers and auto-direction external diagnostic
messages. Existing hostile-content, credential-boundary, exact-payload,
revision, revoke and storage regressions remain green.

Final review verification:

- Focused Vitest (`Settings`, Connector Accounts, Calendar Accounts, `App`,
  i18n): **5 files, 64 passed**, zero failures, with
  `--no-file-parallelism`.
- The first correction run had 23 passed and one failed because the new Hebrew
  assertion exposed the pre-existing title-casing of `current_revision`; the
  implementation was corrected to preserve the backend identifier exactly.
- ESLint: passed after removing one obsolete test-only `waitFor` import.
- TypeScript project check: passed.
- Production Vite build: passed, **145 modules transformed**; the existing
  non-fatal chunk-size advisory remains outside CP130 scope.
- `npm audit --audit-level=high`: passed with **0 vulnerabilities**.
- Unsafe-rendering scan: passed with no prohibited sinks.
- `git diff --check`: passed; only existing LF/CRLF conversion warnings were
  emitted.
- React best-practices review found no new hook, request, rendering,
  accessibility or component-boundary issue.
- Full verification subsequently passed once as recorded above.

Final-review changed paths are `frontend/src/Settings.tsx` and its test,
`frontend/src/ConnectorAccounts.tsx` and its test,
`frontend/src/CalendarAccounts.tsx` and its test,
`frontend/src/i18n/catalogs/settings.ts`, both root catalogs, and this report.
These paths are added to the authoritative cumulative inventory below.

Remaining limitations: CP131 installed-browser acceptance remains out of scope.
The static document
brand title and preserved backend/provider/user values are intentionally not
translated. No confirmed application-owned untranslated UI, RTL, bidi,
keyboard/focus, accessible-name or live-announcement gap remains from this
cross-route review.

## Phase 13 completion and verification

Completed the final two accepted routed views: `/notifications` and
`/context-hub`. Routed coverage is now **24/24**. Notifications now localizes
all application-owned presentation and announcements, uses locale-aware dates,
isolates notice title/body content, and moves focus to the live result after
mark-read success or safe failure. Context Hub now localizes its controls,
validation, facets, pagination, empty/error/loading states, detail panel and
provenance; it uses locale-aware dates/counts, auto-direction for Project/query
content, bidi isolation for returned content, and focuses the existing close
control after both detail success and safe failure.

Phase 13 adds **21 Notifications keys** and **61 Context Hub keys** per
language. Direct parity inspection confirmed **82/82 keys** and identical
interpolation variables (`contextHub.openDetail` uses exactly `{{kind}}` in
both languages). The final catalog contains **1,058 CP130 keys** and **1,065
total keys**, including the seven CP129 foundation keys.

Request regressions preserve notification filtering and mark-read identity,
Context Hub exact Project/unassigned scope, family/kind/trust/state filters,
trimmed query, page size, cursor snapshot and opaque reopen identity. Hostile
mixed-direction content remains inert React text; cursor/reopen identifiers and
private error details remain absent from the DOM and browser storage.

Verification results:

- Focused Vitest (`Automations`/Notifications, `ContextHub`, i18n): **3 files,
  32 passed**, zero failures, with `--no-file-parallelism`.
- The first expanded focused run had **30 passed and 2 failed** only because the
  test cleanup persisted the language preference after clearing storage; cleanup
  ordering was corrected and the unchanged production implementation passed.
- ESLint: passed after removing one obsolete, unused pre-Intl `stamp` helper.
- TypeScript project check: passed.
- Production Vite build: passed, **144 modules transformed**; the existing
  non-fatal chunk-size advisory remains outside CP130 scope.
- `npm audit --audit-level=high`: passed with **0 vulnerabilities**.
- Unsafe-rendering scan found no prohibited HTML/script sink.
- `git diff --check`: passed; only existing LF/CRLF conversion warnings were
  emitted.
- React best-practices review found no new request, hook, focus, rendering or
  component-boundary issue.
- Full verification was not run, as instructed.

Phase 13 changed paths:

- `frontend/src/Automations.tsx`
- `frontend/src/Automations.test.tsx`
- `frontend/src/ContextHub.tsx`
- `frontend/src/ContextHub.test.tsx`
- `frontend/src/i18n/catalogs/en.ts`
- `frontend/src/i18n/catalogs/he.ts`
- `frontend/src/i18n/catalogs/phase13.ts`
- `docs/checkpoint-130-report.md`

## Phase 12 selection and gaps — recorded before implementation

The three selected External Context routes are:

1. External Context hub — `/external-context` (including its Calendar Context
   and Connector Schedule panels).
2. GitHub external snapshot detail — `/external-context/:accountId/:itemId`.
3. Calendar snapshot detail — `/external-context/calendar/:itemId`.

These routes currently contain application-owned English literals for headings,
filters, resource/state labels, loading/empty/error states, refresh and import
actions, schedule controls, lifecycle announcements, metadata, provenance and
navigation. Dates use ISO/ambient presentation; hostile external titles/content,
Project names and account labels lack consistent bidi isolation; UUIDs, external
identities, provider values, URLs, hashes, timezones, cursor/state values and
safe codes lack consistent LTR isolation. All exact-scope requests, pagination,
refresh/import/schedule payloads, credential boundaries and authority omissions
must remain unchanged.

Phase 12 starts from **19/24 completed routed views**. Completing these three
routes will move coverage to **22/24**, leaving **2/24**.

## Phase 12 completion and verification

Completed exactly `/external-context`, `/external-context/:accountId/:itemId`,
and `/external-context/calendar/:itemId`. Routed coverage is now **22/24** under
the accepted inventory, with **2/24 remaining**.

Phase 12 adds **112 External Context keys per language** with identical keys and
interpolation variables. The catalog now contains **976 CP130 keys** and **983
total keys**, including the seven CP129 foundation keys. Application-owned UI
uses the typed catalogs. External titles, bodies and previews render inertly in
`BidiText`; identities, URLs, hashes, provider versions, timezones, safe codes
and revisions use LTR `TechnicalText`. Dates and numbers use the existing Intl
helpers, and dynamic select labels use automatic direction.

Exact-scope requests, cursors, refresh revisions, import preview/confirmation
payloads, schedule transitions and expected revisions remain unchanged.
Focused regressions assert hostile-content inertness, explicit loading,
draft-first scheduling, exact transition payloads and authority omissions.

Verification:

- Focused Vitest (`ExternalContext`, `App`, i18n): **3 files, 48 passed**, zero
  failures, with `--no-file-parallelism`.
- ESLint, TypeScript and production build: passed; **143 modules transformed**.
  The existing non-fatal chunk-size advisory remains outside CP130 scope.
- `npm audit --audit-level=high`: **0 vulnerabilities**.
- Unsafe-rendering scan: no matches for the prohibited HTML/script sinks.
- `git diff --check`: passed; only existing LF/CRLF warnings were emitted.
- React best-practices review: no new issue.
- Full verification was not run, as instructed.

Phase 12 changed paths:

- `frontend/src/ExternalContext.tsx`
- `frontend/src/ExternalContext.test.tsx`
- `frontend/src/i18n/catalogs/en.ts`
- `frontend/src/i18n/catalogs/he.ts`
- `frontend/src/i18n/catalogs/external.ts`
- `docs/checkpoint-130-report.md`

## Phase 11 selection and gaps — recorded before implementation

The three selected unfinished Automations routes are:

1. Automations list — `/automations`.
2. Automation creation — `/automations/new`.
3. Automation detail — `/automations/:automationId`.

These views currently contain application-owned English literals for headings,
definition and schedule labels, validation, lifecycle and execution-mode display,
preview/help text, loading/empty/error states, conflict and mutation
announcements, occurrence history, actions and navigation. Dates use ambient
locale formatting; labels and other user content lack bidi isolation; Automation,
Project, occurrence and Run UUIDs, IANA timezone names, backend enums, revisions,
safe codes and UTC schedule values lack consistent LTR isolation. The shared
Schedule Editor is in scope only as embedded UI for these three routes.
Notification Inbox remains explicitly outside Phase 11.

Phase 11 starts from **16/24 completed routed views**. Completing these three
routes will move coverage to **19/24**, leaving **5/24**.

## Phase 10 selection and gaps — recorded before implementation

Selected from the documented priority order:

1. Agent Runs list/create — `/agents`.
2. Agent Run detail — `/agents/:runId`.

Both routed views currently contain application-owned English literals across
creation validation, loading/empty/error states, Run lifecycle actions and live
announcements, metadata, plans, execution results, Research and Curator results,
Approval review, and scheduled-Agent result panels. Dates use the ambient locale;
dynamic goals, summaries, findings, previews and conditions lack consistent bidi
isolation; UUIDs, hashes, registry/policy/tool identities, backend states and safe
status codes lack intentional LTR isolation. All request bodies, revisions,
approval decisions, Run state transitions, ordering, authorization and
reconciliation behavior must remain unchanged.

Phase 10 starts from **14/24 completed routed views**. Completing these two routes
will move coverage to **16/24**, leaving **8/24**.

## Phase 9 selection and gaps — recorded before implementation

Selected from the documented priority order:

1. Search — `/search`.
2. Answers — `/answers`.

Both retrieval views currently use application-owned English literals for page
and form headings, modes, filters, validation, actions, loading/idle/error/empty
states, result summaries, ranking explanations, answer status, evidence labels
and accessible announcements. Search ranks/scores and Answer citation signals
use ad hoc numeric presentation; mixed-direction Memory content, titles, answer
text and citation labels lack consistent isolation; Project UUIDs, Memory UUIDs,
backend modes/status/type values and technical ranks/signals lack intentional LTR
isolation. Request bodies, modes, filters, result ordering, ranks, scores,
citations and provider-safe errors must remain authoritative and unchanged.

Phase 9 starts from **12/24 completed routed views**. Completing these two routes
will move coverage to **14/24**, leaving **10/24**.

## Phase 8 selection and gaps — recorded before implementation

Selected from the documented priority order:

1. Proposals list — `/proposals`.
2. Proposal detail — `/proposals/:proposalId`.

Before implementation both routes use application-owned English literals for
headings, filters, validation, status labels, pagination, loading/empty/error
states, review actions, confirmation, mutation results, metadata, evidence and
accessible status naming. They use ambient-locale dates, render dynamic mixed-
direction proposal/provenance/evidence text without consistent isolation, and
display technical IDs/provider/model/hash values without explicit LTR isolation.
Their request parameters, review decisions, notes, IDs and payloads are already
the authoritative domain contract and must remain unchanged.

Phase 8 starts from **10/24 completed routed views** and selects these two views;
successful completion will move coverage to **12/24**, leaving **12/24**.

## Phase 7 selection and route accounting — recorded before implementation

The accepted 24-route inventory is reused without repeating discovery. Before
Phase 7, **8/24 routed views are complete** and **16/24 remain**. Completed
routed views are Home, Capture Inbox, Projects list/create, Project detail,
Sources list/create, Source detail, Document ingestion, and Source Document
detail.

Shared shell/navigation, command palette, not-found presentation, and shared
dialog behavior are completed shared components, not additional routed views.
Quick Capture, the Capture detail drawer, and the extraction panel are completed
embedded panels, not additional routed views.

Selected Phase 7 views from the documented priority order:

1. Memories list — `/memories`.
2. Memory detail — `/memories/:memoryId`.

Phase 7 completed exactly the two selected views, moving routed coverage to
**10/24** and leaving **14/24** routed
views. The remaining inventory is Proposals list/detail, Search, Answers, Agent
Runs list/detail, Automations list/create/detail, Notifications, External
Context, its GitHub/Calendar detail views, Context Hub, and Settings. The
accepted inventory groups application-owned composed panels under their routed
view rather than inflating the route count.

## Phase 6 selection — recorded before implementation

Selected unfinished routed views:

1. Document ingestion — `/sources/:sourceId/ingest`.
2. Source Document detail — `/source-documents/:documentId`.

This is the report's recommended two-view provenance batch. It keeps upload,
extraction-run, Source, document, and chunk presentation within one ownership
boundary and stays below the three-view limit.

Coverage remaining after this selection: Memories list/detail, Proposals
list/detail, Search, Answers, Agent Runs list/detail, Automations list/create/
detail, Notifications, External Context list/GitHub detail/Calendar detail,
Context Hub, Settings and its connector/import/export/diagnostic/maintenance/
extraction panels, followed by final static catalog and cross-route closure.

Phase 6 completed exactly these two selected views. No remaining route or
backend surface was changed.

## Phase 5 selection and completion

Phase 5 localized only the requested coherent Source boundary:

1. Sources list/create — `/sources`.
2. Source detail — `/sources/:sourceId`.

Document ingestion and document detail were not selected. CP130 remains in
progress, Full verification has not run, and CP131 has not started. The rejected
broad mechanical migration remains rolled back; Phase 5 changes were made by
manual ownership review.

## Phase 4 selection — recorded before implementation and completed

Selected unfinished routed views:

1. Projects list/create — `/projects`.
2. Project detail — `/projects/:projectId`.

This is one coherent Project UI boundary and stays below the three-view limit.
Sources and Documents are explicitly not selected for Phase 4.

CP130 remains in progress. Full verification has not run, and CP131 has not
started. The rejected broad mechanical migration remains rolled back; all
production localization is manual and ownership-reviewed.

## Exact completed surfaces

### Phase 1 — shared shell

- Primary/child navigation, collapsed/mobile states, and group announcements.
- Command palette, quick switch, theme controls, and tooltips.
- Persistent Capture launcher, not-found screen, and shared dialog close name.
- 42 typed EN/HE keys.

### Phase 2 — Home (`/`)

- Headings, context controls, actions, previews, accessible names, and all
  loading/empty/error/service states.
- Dynamic Project, Capture, proposal, and notification content stays isolated
  and byte-preserved.
- 48 typed EN/HE keys.

### Phase 3 — Quick Capture and Capture Inbox (`/inbox`)

Only these Capture surfaces were added in Phase 3:

- Quick Capture dialog heading, description, Capture/scope labels, Unassigned
  option, validation and project-load errors, saving/failure states, Save and
  Cancel actions, and successful-save live announcement.
- Inbox page heading/description, state tablist and three translated lifecycle
  labels, exact-scope and lexical-search controls, Search/Clear, pagination,
  localized list heading, count/loading/empty/error announcements, and Project
  load failure.
- Detail dialog heading/close name, metadata labels, edit/reassign/convert,
  discard/restore/reopen actions, conflict/action/Source announcements, and
  authorized Source labels.
- 59 typed EN/HE Capture keys. The cumulative CP130 addition is **149 keys**,
  with identical catalog shape and interpolation-variable parity.

No confirmation-action redesign, authoritative navigation change, filter
reconciliation redesign, new workflow, or other CP132 behavior was added.

### Phase 4 — Projects list/create and detail

The two predeclared views are complete:

- `/projects`: page heading/description, create actions and dialog, validation,
  loading/empty/error states, retry, Project cards, pagination accessible name,
  page number, Previous/Next controls, and create-failure state.
- `/projects/:projectId`: loading, invalid, missing and safe-error projections;
  dynamic heading/description; metadata disclosure; ID, created/updated labels;
  retry and back navigation.
- 39 typed EN/HE Project keys. The cumulative CP130 addition is **188 keys**
  (195 total catalog keys including the seven CP129 foundation keys).

Project creation now opts into the shared dialog's optional initial-focus ref so
the name field receives focus. Dialogs without that prop retain their existing
focus behavior. No Project request, payload, route, validation bound, or domain
behavior changed.

### Phase 5 — Sources list/create and Source detail

- `/sources`: heading and description, create action/dialog, labels, optional
  markers, validation, create failure, loading/empty/error states, retry,
  pagination name/page/actions, and localized date/number presentation.
- `/sources/:sourceId`: heading/fallback, loading/invalid/missing/error states,
  retry, metadata labels, empty fallbacks, document and linked-Memory summaries,
  pagination, ingest action, and back navigation.
- 51 typed EN/HE Source keys. The cumulative CP130 addition is **239 keys**
  (**246 total catalog keys**, including the seven CP129 foundation keys).
- EN and HE have identical Source keys and interpolation variables. Dynamic
  names, filenames, locations, URLs, UUIDs, checksums, types, statuses, and API
  values are not catalog entries and remain byte-preserved.

### Phase 6 — Document ingestion and Source Document detail

- `/sources/:sourceId/ingest`: heading/description, format and input labels,
  optional marker, JSON/TXT/PDF options, all local validation and focus targets,
  submit/failure states, invalid-Source projection, and back navigation.
- `/source-documents/:documentId`: heading, loading/invalid/missing/error
  projections, retry, metadata labels and fallbacks, chunk empty/pagination
  states, accessible pagination name, chunk metadata, and back navigation.
- The embedded extraction panel is localized because it is part of Source
  Document detail: phase badge, live status announcements, confirmation,
  recovery/failure states, actions, provider-readiness notice, and disclosure
  labels.
- 55 Document keys and 50 extraction-panel keys were added. The cumulative
  CP130 addition is **344 keys** (**351 total catalog keys**, including the seven
  CP129 foundation keys), with identical EN/HE keys and interpolation variables.

### Phase 7 — Memories list and Memory detail

- `/memories`: heading/description, filter labels/options, advanced disclosure,
  validation and focus target, project-suggestion warning, list loading/error/
  empty states, retry, cards, translated status display, page number,
  pagination actions and accessible name.
- `/memories/:memoryId`: loading/invalid/missing/error projections, status live
  region, metadata and fallbacks, provenance, quality validation/actions,
  lifecycle confirmation/results, advisory loading/error/empty/results, retry,
  and back navigation.
- 94 typed EN/HE Memory keys were added. The cumulative CP130 addition is
  **438 keys** (**445 total catalog keys**, including seven CP129 foundation
  keys), with identical catalog shape and interpolation-variable parity.
- Status filter and mutation values remain the original backend enum strings;
  only application-owned presentation is translated.

### Phase 8 — Proposals list and Proposal detail

- `/proposals`: heading/description, review and Project filters, validation,
  Project-suggestion warning, queue/page labels, loading/error/empty states,
  retry, proposal cards, translated review-status display, provenance links,
  pagination actions and accessible pagination name.
- `/proposals/:proposalId`: loading/invalid/missing/error projections, accessible
  live status, metadata/fallbacks, proposed content and immutable evidence
  snapshot, review-note validation/focus, approve/reject/promote confirmations,
  completion/conflict/failure messages, and back navigation.
- 67 typed EN/HE Proposal keys were added. The cumulative CP130 addition is
  **505 keys** (**512 total catalog keys**, including seven CP129 foundation
  keys), with identical catalog shape and interpolation-variable parity.
- Phase 8 completes **12/24 routed views**; **12/24 remain**.

### Phase 9 — Search and Answers

- `/search`: page/form headings, search modes, filter labels/options, all local
  validation and focus targets, submit/loading/idle/error/empty/retry states,
  result count announcement, status/type display, ranking explanation labels,
  matched-channel descriptions and result metadata.
- `/answers`: page/form headings, Project/question/mode/limit labels, all local
  validation and focus targets, submit/loading/idle/error/retry states, answer
  status/mode, evidence empty state, citation labels/ranks and score fallbacks.
- Whitelisted provider-safe errors are mapped to typed locale keys in the UI;
  unrecognized details remain the existing generic safe error and are never
  rendered.
- 65 Search keys and 40 Answer keys were added. The cumulative CP130 addition is
  **610 keys** (**617 total catalog keys**, including seven CP129 foundation
  keys), with identical EN/HE catalog shape and interpolation-variable parity.
- Phase 9 completes **14/24 routed views**; **10/24 remain**.

### Phase 10 — Agent Runs list/create and Agent Run detail

- `/agents`: headings, Run creation labels and validation, fixed/manual Agent
  choices, exact scope controls, creation state, list loading/error/empty states,
  refresh, translated Run states and localized timestamps.
- `/agents/:runId`: invalid/loading/missing/error projections, Run state and live
  announcements, lifecycle actions, metadata, plans and Steps, execution,
  Research and Curator results, Approval review, Daily Brief and Project Watch
  results, and back navigation.
- 131 typed EN/HE Agent keys were added. The cumulative CP130 addition is
  **741 keys** (**748 total catalog keys**, including seven CP129 foundation
  keys), with identical catalog shape and interpolation-variable parity.
- Phase 10 completes **16/24 routed views**; **8/24 remain**.

### Phase 11 — Automations list, creation and detail

- `/automations`: headings, actions, lifecycle/scope/Agent/mode/schedule display,
  localized timestamps, and loading/error/empty/live states.
- `/automations/new`: draft explanation, fixed-Agent and exact-scope controls,
  validation summary and focus, schedule types/weekdays/policies/bounds, DST
  guidance, calculation-only preview and create action.
- `/automations/:automationId`: loading/error projection, lifecycle actions and
  confirmation, revision-aware definition editing, execution-mode changes,
  authoritative conflicts, metadata, occurrence history, linked Run navigation,
  and localized live announcements with focus for every save, conflict,
  execution-mode success and safe-error outcome.
- The embedded Schedule Editor is localized only for these routes. Notification
  Inbox remains outside Phase 11.
- 123 typed EN/HE Automation keys were added. The cumulative CP130 addition is
  **864 keys** (**871 total catalog keys**, including seven CP129 foundation
  keys), with identical catalog shape and interpolation-variable parity.
- Phase 11 completes **19/24 routed views**; **5/24 remain**.

## RTL, bidi, and accessibility evidence

- Hebrew Quick Capture asserts its translated dialog name, labels, Unassigned
  value, Save/Cancel controls, initial textarea focus, reverse-tab focus trap,
  Escape close, and localized empty-text alert with focus returned to the field.
- Hebrew Inbox asserts the translated page heading, tablist accessible name,
  selected lifecycle tab, search label, detail heading, metadata disclosure,
  close accessible name, and revision isolation.
- English-substring alert detection was removed. Notice state now carries an
  explicit `status`/`alert` semantic, so roles remain correct in both languages.
- Capture/Project/Source user content uses `BidiText` or `dir="auto"`. Revision,
  Source type, and formatted Source timestamp use `TechnicalText` LTR isolation.
- Source time presentation now uses the existing explicit-locale `Intl` helper;
  the stored/API timestamp is never mutated.
- Capture list alignment uses logical `text-align: start`; Capture block margins
  use logical block properties. Existing dialog/grid layout is direction-neutral.
- The hostile Hebrew test preserves exact mixed Hebrew/English text, numbers,
  markup-like input, and a bidi override, while proving no image element is
  created. Existing complete hostile corpus and overflow regressions remain
  green.
- Hebrew Projects coverage asserts translated list, pagination, create dialog,
  validation alert/focus, detail labels and back navigation under root RTL.
  Hostile mixed Project names/descriptions render inert through `BidiText` with
  exact bytes; no injected image or SVG element is created.
- Project UUIDs use `TechnicalText` with exact LTR bytes. Project timestamps use
  the existing explicit-locale formatter inside LTR isolation while the source
  API timestamp strings remain unchanged. Project grid and pagination styles
  already use direction-neutral or logical layout, so no Project CSS override
  was necessary.
- Hebrew Source coverage asserts root RTL, translated list/create/detail
  surfaces, dialog initial focus, validation alert/focus, accessible pagination,
  ingest and back navigation, and exact request URLs.
- Source names, document filenames, Memory titles, and source locations use
  `BidiText` (`bdi dir="auto"`). UUIDs, references, checksums, Source/document
  types and statuses, counts, and formatted timestamps use LTR
  `TechnicalText`. Hostile mixed-direction markup-like values retain exact text
  and create no image or SVG nodes.
- Source grids, rows, dialog layout, and pagination are direction-neutral or use
  existing logical layout rules; no new physical-direction CSS was needed.
- Hebrew ingestion coverage asserts translated headings, labels, validation
  alert and focus, root RTL, inert hostile mixed-direction text, and the exact
  unchanged JSON ingestion body.
- Hebrew Document detail coverage asserts translated metadata, pagination and
  extraction live status. Filenames, chunk text, and locators use `BidiText`;
  UUIDs, media/status values, sizes, counts and locale-formatted timestamps use
  `TechnicalText`. Hostile markup-like filename/chunk values create no image,
  SVG, or script element.
- Provider/model/operation identities remain LTR-isolated and untranslated.
  Extraction phases and application-owned announcements are translated without
  changing recovery identities, scopes, operation IDs, timeouts, confirmation
  behavior, or request bodies. Existing direction-neutral grids and logical
  chunk-list indentation required no Phase 6 CSS change.
- Hebrew Memories coverage asserts translated headings, filter labels/statuses,
  RTL root direction, accessible pagination, and the unchanged `expired` API
  query value. Hostile title/summary text is inert, byte-preserved, and rendered
  through `BidiText` without creating an image.
- Hebrew Memory detail coverage asserts translated status and headings, exact
  four-request retrieval behavior, and inert hostile content, Source name,
  location and advisory reason. UUIDs, Source types, references, checksums,
  classifications and numeric signals are LTR-isolated; dynamic natural-language
  content uses `BidiText`. No script or SVG node is created.
- Memory dates and scores use the existing explicit-locale `Intl` helpers.
  Existing filter, list, detail and advisory CSS is logical or direction-neutral,
  so Phase 7 required no CSS override.
- Hebrew Proposal queue coverage asserts translated headings, filters/statuses,
  RTL root direction, accessible pagination, and the unchanged `approved` API
  query value. Hostile title/content/Source-name text is byte-preserved through
  `BidiText` and creates no image element.
- Hebrew Proposal detail coverage asserts localized accessible status, review
  note focus/validation, confirmation, completion announcement, exact rejection
  endpoint and exact `{ review_note }` payload. Hostile content, evidence and
  locator text remain inert; run/provider/model/version strings, UUIDs, hashes,
  numeric ranges and formatted timestamps use LTR isolation. No script or SVG
  node is created.
- Proposal dates and numbers use explicit-locale `Intl` helpers. Existing queue,
  detail, evidence and action layout is logical or direction-neutral, requiring
  no Phase 8 CSS override.
- Hebrew Search coverage asserts translated headings/modes, RTL root direction,
  localized ranking explanations, exact unchanged hybrid request body and inert
  hostile title/summary rendering. Memory/Project UUIDs, ranks, scores and
  backend filter/mode values remain LTR-isolated and byte-preserved.
- Hebrew Answers coverage asserts translated headings/actions/status, exact
  unchanged hybrid request body, and inert hostile answer/title/evidence text.
  Citation labels, Memory UUIDs, ranks and retrieval scores use LTR isolation;
  no script, SVG or image element is created.
- Search ranks/signals and Answer citation ranks/scores use explicit-locale
  `Intl` helpers while preserving backend ordering and numeric values. Existing
  search/evidence grids and result layouts are logical or direction-neutral, so
  Phase 9 required no CSS override.
- Hebrew Agent Runs coverage asserts translated headings and controls, root RTL,
  exact scope and an unchanged hostile mixed-direction creation payload. Goal
  text uses `dir="auto"`; Agent kind/version and Project UUID inputs remain LTR.
- Agent Run detail isolates dynamic goals, plan conditions, safe summaries,
  findings, claims and Approval previews with `BidiText`. UUIDs, policy/registry/
  tool identities, backend codes, versions, evidence JSON, citation identities
  and locale-formatted timestamps use explicit LTR isolation. Hostile markup-like
  content remains byte-preserved and creates no SVG or image element.
- Agent dates and numbers use explicit-locale `Intl` helpers. Existing Agent
  list/detail/action structures are logical or direction-neutral, so Phase 10
  required no CSS change.
- Hebrew Automations coverage asserts translated list/create/detail headings and
  controls, root RTL, validation-summary focus, localized schedule preview and
  exact unchanged create and revision-aware lifecycle payloads. Execution-mode
  success and safe-error outcomes move focus to the localized live region.
- User-controlled Automation labels use `BidiText` or `dir="auto"`. Project,
  Automation, occurrence and Run UUIDs, IANA timezone names, schedule instants,
  revisions, Agent versions and safe backend codes use LTR isolation. Hostile
  markup-like mixed Hebrew/English labels remain inert and byte-preserved; no
  image, SVG or script element is created.
- Dates and counts use explicit-locale `Intl` helpers. Existing Automation forms,
  lists, action rows and history are direction-neutral, so Phase 11 required no
  CSS change.

## Security and behavior preservation

The existing Capture suite still proves:

- Exact Project versus explicit-Unassigned browse/search/pagination requests.
- Cursor invalidation and stale-response fencing.
- Private in-memory idempotency-key reuse/rotation without browser persistence.
- Authoritative revision-conflict refresh and deliberate retry.
- Exact-scope edit, reassign, discard, restore, conversion, and Source resolver
  payloads; no unscoped Source fetch.
- Malformed conflict projection rejection, inert hostile rendering, no polling,
  and the joined Quick Capture-to-scoped-Source lifecycle.

The Hebrew Inbox regression additionally asserts that localization leaves the
request body exactly `{ scope: { unassigned: true }, states: ["pending"],
page_size: 25 }`. UUIDs, opaque cursors, revisions, idempotency identities,
scope values, API states, Source types, and request/response payloads remain
untranslated and byte-preserved.

Existing Project regressions continue to prove one bounded list request per
page, real offset pagination, safe retry without polling/persistence, exact
trimmed create payloads, duplicate-submit prevention, safe failure retention,
request cancellation, malformed-route rejection before fetch, and distinct
missing versus safe-error projections.

Existing and new Source regressions prove one bounded list request per page,
exact offsets, safe retry, exact trimmed creation payloads, duplicate-submit
prevention, cancellation, malformed UUID rejection before fetch, distinct 404
and safe-error projections, and the exact three authorized detail requests.
Localization does not alter Source creation, detail retrieval, navigation,
authorization, payloads, or external/user-controlled values.

Document and extraction regressions continue to prove exact text and multipart
ingestion payloads, validation bounds, duplicate-submit prevention, cancellation,
malformed response rejection, exact Document/chunk/configuration requests,
bounded reconciliation, request fencing, scope preservation, operation-identity
validation, recovery limits, and no duplicate provider work. Phase 6 changes
only presentation and translated application-owned state.

Existing Memory regressions continue to prove no list-card evidence disclosure
or N+1 detail requests, exact persisted filter/pagination queries, safe retry,
local malformed-UUID rejection, ordered detail/provenance/advisory retrieval,
exact quality payloads with authoritative refresh, and rejection of self-
supersession without a mutation request. Localization changes no workflow,
scope, request identity, confirmation, or authorization behavior.

Existing Proposal regressions continue to prove list cards omit private evidence
and avoid N+1 detail reads, status filtering uses backend enum values, retry is
manual, evidence appears only after detail retrieval, confirmations gate review,
and malformed identifiers cause no request. Phase 8 retains exact decision,
note, refresh, promotion, authorization and payload behavior.

Search and Answer regressions continue to prove explicit-submit-only behavior,
first-invalid-control focus, exact request bodies, backend order/rank retention,
no fallback endpoints or N+1 detail reads, null-signal omission, payload-shape
rejection, provider-detail redaction, duplicate prevention, cancellation and
latest-response fencing. Localization changes no retrieval mode, query, scope,
filter, citation, retry or security contract.

Agent Run regressions continue to prove exact nullable Project scope, fixed and
manual Agent identities, exact revisions and request bodies, explicit-only
planning/execution/cancellation, interruption reconciliation without duplicate
work, conflict refresh, bounded public projections, private-field rejection and
exact Approval decisions without execution. Localization changes no Run, Plan,
execution, Approval, authorization, reconciliation or navigation contract.

Automation regressions preserve explicit refresh without polling, exact draft
creation with `create_only`, schedule preview-before-create/save, exact nullable
Project scope, fixed Agent/version identities, revision-aware lifecycle and
execution-mode payloads, conflict retention, linked-Run navigation, bounded
occurrence history and safe server-detail redaction. Localization changes no
scheduler, occurrence, recovery, approval, execution, cancellation,
authorization or API contract.

## Verification

Final Phase 11 verification:

- Catalog audit: **123 Automation keys in EN and 123 in HE**, with exact key
  order and interpolation-variable parity.
- Vitest: **3 files, 49 passed**, zero failures — Automations, `App`, and
  CP129/i18n contracts using `--no-file-parallelism`.
- ESLint: passed.
- TypeScript project check: passed.
- Production Vite build: passed, **142 modules transformed**. The existing
  non-fatal chunk-size advisory remains outside CP130 scope.
- `npm audit --audit-level=low`: passed with **0 vulnerabilities**.
- Unsafe HTML-rendering omission scan: passed with no matches.
- React best-practices review found no new effect, listener, hook,
  accessibility or component-boundary issue. Validation focus is synchronized
  after error-summary render; detail announcements use the existing live region.
- Full verification was not run.

Prior Phase 10 verification:

- Vitest: **3 files, 72 passed**, zero failures — complete Agent Runs domain/UI,
  `App`, and CP129/i18n contracts using `--no-file-parallelism`.
- The first post-localization Agent run had **13 passed and 17 failed** because
  existing assertions expected raw backend state text or unsplit text nodes.
  Assertions were updated to verify localized state presentation and explicit
  bidi isolation; the unchanged domain suite then passed as recorded above.
- ESLint: passed.
- TypeScript project check: passed.
- Production Vite build: passed, **142 modules transformed**. The existing
  non-fatal chunk-size advisory remains outside CP130 scope.
- `npm audit --audit-level=low`: passed with **0 vulnerabilities**.
- Unsafe HTML-rendering omission scan: passed with no matches.
- React best-practices review found no new effect, listener, hook,
  accessibility or component-boundary issue.
- Full verification was not run.

Prior Phase 9 verification:

- Vitest: **4 files, 67 passed**, zero failures — complete Search and Answers
  domain/UI, `App`, and CP129/i18n contracts. The command used
  `--no-file-parallelism` for the repository's established stable focused-test
  mode.
- The first post-localization focused run had **34 passed and one failed**: an
  existing Search assertion expected the combined text `Rank 8`, while the new
  required `TechnicalText` isolation split the rank into a child `bdi`. The
  assertion was updated to verify the isolated rank and the unchanged full
  suite then passed as recorded above.
- ESLint: passed.
- TypeScript project check: passed.
- Production Vite build: passed, **142 modules transformed**. The existing
  non-fatal chunk-size advisory remains outside CP130 scope.
- `npm audit --audit-level=low`: passed with **0 vulnerabilities**.
- `git diff --check` and the unsafe HTML-rendering omission scan: passed. The
  remaining physical block-margin declarations reported by the broad CSS scan
  are pre-existing outside the Phase 3 Capture selectors; changed Capture CSS
  uses logical properties and `text-align: start`.
- React best-practices review: no new request-effect, listener, hook,
  accessibility, or component-boundary issue.
- Full verification was not run.

## Changed paths

Phase 11 changed:

- `frontend/src/Automations.tsx`
- `frontend/src/Automations.test.tsx`
- `frontend/src/i18n/catalogs/en.ts`
- `frontend/src/i18n/catalogs/he.ts`
- `docs/checkpoint-130-report.md`

Phase 10 changed:

- `frontend/src/Agents.tsx`
- `frontend/src/Agents.test.tsx`
- `frontend/src/i18n/catalogs/en.ts`
- `frontend/src/i18n/catalogs/he.ts`
- `docs/checkpoint-130-report.md`

Phase 9 changed:

- `frontend/src/i18n/catalogs/en.ts`
- `frontend/src/i18n/catalogs/he.ts`
- `frontend/src/Search.tsx`
- `frontend/src/Search.test.tsx`
- `frontend/src/Answers.tsx`
- `frontend/src/Answers.test.tsx`
- `docs/checkpoint-130-report.md`

The cumulative uncommitted CP130 worktree also contains accepted Phase 1–8
changes in:

- `frontend/src/i18n/catalogs/en.ts`
- `frontend/src/i18n/catalogs/he.ts`
- `frontend/src/Projects.tsx`
- `frontend/src/Projects.test.tsx`
- `frontend/src/Sources.tsx`
- `frontend/src/Sources.test.tsx`
- `frontend/src/Documents.tsx`
- `frontend/src/Documents.test.tsx`
- `frontend/src/ExtractionPanel.tsx`
- `frontend/src/ExtractionPanel.test.tsx`
- `frontend/src/Memories.tsx`
- `frontend/src/Memories.test.tsx`
- `frontend/src/Proposals.tsx`
- `frontend/src/Proposals.test.tsx`
- `frontend/src/Workspace.tsx`
- `frontend/src/App.tsx`
- `frontend/src/App.test.tsx`
- `frontend/src/Capture.tsx`
- `frontend/src/Capture.test.tsx`
- `frontend/src/styles.css`
- `frontend/src/Workspace.test.tsx`

The authoritative cumulative uncommitted CP130 changed-path inventory is the
union of the Phase 9, Phase 10, Phase 11, Phase 12 and Phase 13 lists above plus
the accepted Phase 1–8 list. It currently consists of the report and these
frontend paths: `Agents.tsx`/tests, `Answers.tsx`/tests, `App.tsx`/tests,
`Automations.tsx`/tests, `Capture.tsx`/tests, `ContextHub.tsx`/tests,
`Documents.tsx`/tests, `ExternalContext.tsx`/tests, `ExtractionPanel.tsx`/tests,
`Memories.tsx`/tests, `Projects.tsx`/tests, `Proposals.tsx`/tests,
`Search.tsx`/tests, `Settings.tsx`/tests, `Sources.tsx`/tests,
`ConnectorAccounts.tsx`/tests, `CalendarAccounts.tsx`/tests,
`Workspace.tsx`/tests, `styles.css`,
`i18n/catalogs/en.ts`, `i18n/catalogs/he.ts`, `i18n/catalogs/external.ts`,
`i18n/catalogs/phase13.ts`, and `i18n/catalogs/settings.ts`.
It includes production implementations, catalogs and regression tests; it is
not limited to the most recently edited files.

No backend, API, schema, database, retrieval, provider/model, dependency, or
stored-content contract changed.

## Remaining limitations

All **24/24 accepted routed views** and the audited shared/composed Settings
surfaces are localized. Catalog parity, hostile-bidi/inert rendering,
cross-route keyboard/accessibility, RTL consistency and identifier/payload
preservation passed the focused, cross-route and Full verification evidence
recorded above.

There are no CP130 blockers. CP131 installed-browser acceptance remains pending
and out of scope by instruction.

Nothing is staged, committed, pushed, or submitted as a PR.
