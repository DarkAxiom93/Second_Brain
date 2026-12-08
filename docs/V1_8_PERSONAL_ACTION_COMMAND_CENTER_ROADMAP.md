# Local V1.8 Personal Action & Command Center roadmap

Status: proposed by Checkpoint 124; architecture only. Local V1.7 is the current
published release and Local V1.6 is its preceding recovery release.

## Product decision

V1.8 has two internal delivery phases. Phase A, **Reliability, Localization and
Usability**, covers proposal-provider reliability, explicit Windows start/stop/
shortcut installation, complete English and Hebrew localization, RTL/LTR and
mixed-direction behavior, Capture discoverability, installed-browser acceptance,
and a separate Hebrew retrieval baseline. Phase B, **Personal Action & Command
Center**, covers first-class manual Tasks, explicit Capture-to-Task, and a
deterministic read-only personal dashboard.

CP124 authorizes no executable work. V1.8 adds no automatic AI task creation,
external action, autonomous execution, authentication, global-scope bypass, or
new Agent/Automation authority.

## Provider reliability contract

### Incident and current limitation

One persisted extraction failed with `invalid_provider_response` after about 21
seconds. The frontend used its generic five-second timeout; backend extraction
was configured for 60 seconds and supports `(0, 300]`. Credential presence proved
local configuration, not live provider readiness. The upstream cause is
unresolved; CP124 approves no live/paid call or model replacement.

Current code commits a unique run as `pending` before provider latency. Completed
identity replays, failed identity can be explicitly retried, and pending identity
returns `extraction already in progress`. Provider/validation errors normally
fail the run, but browser abandonment, process interruption, or ambiguous
finalization can leave it pending. There is no extraction status/cancellation/
recovery route, age or lease, so the identity can remain blocked indefinitely.

### Required design

- Use an extraction-specific frontend timeout derived from the validated backend
  setting plus a small documented transport margin; never silently cap a valid
  backend timeout at five seconds.
- Separate intentional local cancellation from `local_timeout`. Neither proves
  provider/server termination.
- Use a closed safe taxonomy: `provider_not_configured`,
  `provider_not_verified`, `provider_timeout`, `provider_unavailable`,
  `provider_failed`, `invalid_provider_response`, `local_timeout`,
  `cancelled_by_user`, `ambiguous_outcome`, and `database_unavailable`.
- Distinguish `locally_configured` from time-bounded `provider_verified`.
  Credential presence and historic success do not establish current readiness.
- Reconcile only an exact scoped extraction identity and run UUID through a
  bounded read-only, content-free projection. The operation must bind the run UUID
  to its exact document and Source identity, exact Project or explicit-unassigned
  scope, provider, model, prompt version, and input hash. Every reconciliation
  read revalidates the Source through the existing authoritative Source scope
  guard. Legacy Sources retain existing behavior; capture-bound Sources reject
  unauthorized scope, identifier substitution, and cross-scope lookup.
- If the original request times out before returning a run UUID, reconciliation
  uses a server-issued opaque operation identity returned before provider work or
  an equivalently exact, authorization-bound mechanism selected in CP125. It must
  not guess a run UUID, select an unrestricted latest run, or perform a global
  search. Exact route, token, and response design remain CP125 decisions.
- Treat `extraction_already_in_progress` as a closed safe outcome. It returns no
  unrelated run identity or content and directs the caller only to authorized
  reconciliation; it does not trigger a second provider request.
- Bounded polling is allowed only after ambiguity and stops on deadline,
  supersession, unmount, or terminal state.
- Never automatically retry after timeout, cancellation, disconnect, or another
  ambiguous outcome. Explicit retry requires authoritative terminal evidence.
  In short: no automatic retry is permitted after an ambiguous outcome.
- Preserve document/provider/model/prompt/input-hash identity, locking, atomic
  proposal finalization, strict validation, exact evidence, immutable provenance,
  explicit review, and separate promotion.
- Logs and public responses contain no secret, raw exception, prompt, payload,
  document/proposal/evidence content, database URL, path, or environment value.

The historical `invalid_provider_response` value remains evidence of the observed
incident. CP125 may define narrower future safe subcategories, but must not
rewrite that history, weaken response/evidence validation, or claim diagnostics
alone resolved the underlying provider failure.

Whether server-side cancellation is safely possible, and how an orphaned pending
run can be terminally reconciled without falsely declaring remote work absent,
remain CP125 decisions.

## Windows launcher architecture

CP127 plans PowerShell 5.1-compatible start, stop, and explicit shortcut-install
scripts that reuse existing `dev-up.ps1`, `start-api.ps1`, and
`frontend-dev.ps1` contracts.

### Start

1. Resolve and validate the canonical repository through expected markers
   (`pyproject.toml`, `compose.yaml`, `app`, `frontend`, `.venv`); reject ambiguous
   reparse/symlink identity.
2. Check PowerShell, the project Python 3.12 environment, Docker Compose, Node/npm,
   and installed frontend dependencies. Install or update nothing.
3. Acquire the exclusive per-repository lock before authoritative service
   inspection or any startup decision; hold it through ownership publication so
   concurrent launchers cannot check and then both start.
4. Docker Desktop startup is an explicit user option, never implicit. Poll Docker
   readiness with a bound and a safe timeout.
5. Classify every service as exactly one of: created and owned by the current launcher instance;
   previously launcher-owned with independently verified persisted ownership;
   healthy pre-existing and reused without acquiring shutdown authority; or
   unrelated/ambiguous, which causes safe refusal. A healthy probe never transfers
   ownership.
6. Validate required ports and exact Compose project/database service. Before
   accepting a new or pre-existing database, validate both the parsed configured
   database identity and live `current_database()` as exactly `second_brain`.
   A listener alone is not identity. Require bounded direct API and proxied UI
   readiness.
7. Publish a versioned runtime ownership manifest from an exclusively created
   same-directory temporary file: serialize and validate the complete value,
   flush and close it, then atomically publish/replace it. It contains canonical
   repository fingerprint, random launch nonce, creation time, parent/child PID
   plus process creation time and role, database start ownership, and exact log
   identities. Store no secret, environment value, content, or credential-bearing
   command line.
8. Persist recoverable, generation-fenced startup ownership bookkeeping before
   and after each process creation so interruption before final manifest
   publication cannot make a created process appear unowned or authorize a guess.
   Recovery may promote only completely verified bookkeeping; uncertainty fails
   closed and preserves the evidence.
9. Ownership requires PID, creation time, executable, ancestry, nonce, repository
   fingerprint, owned ports, and probes together. PID alone grants no authority.
   Malformed/stale manifests fail closed; PID reuse cannot authorize termination.
10. Start database, API, and frontend in order. Do not install dependencies, run
   migrations, start schedulers/recovery, or call providers. Migration failure
   remains an API-startup failure.
11. On partial failure, stop only exact current-nonce children; reused non-owned
   services remain running. Stop PostgreSQL only if this launch changed it from
   stopped to running. Preserve the container and named volume.
12. Open the installed default browser only after direct and proxied readiness.

### Stop, logs, and shortcut

Stop uses the same lock, validates every manifest/process fact, requests graceful
frontend/API shutdown, waits a bound, then applies a narrow fallback only to
verified descendants. It never kills by port/name/PID alone. It uses
`docker compose stop db` only with proved launcher ownership and never `down -v`.
After the original launcher exits, a later Stop invocation independently verifies
persisted ownership using process creation time, executable/tree identity, nonce,
repository identity, bookkeeping generation, ports, and probes; it never depends
on the original parent remaining alive. Uncertainty retains evidence and grants
no kill authority. Reused non-owned services remain running during shutdown and
rollback.

Logs live in one repository-owned runtime directory with fixed per-launch names.
Retention touches only exact manifest-owned closed files. Redirected arbitrary
subprocess output is not automatically safe; only allowlisted, sanitized local
summaries may be retained.

Shortcut installation is a separate explicit action. It creates/updates explicit
per-user Start and Stop desktop shortcuts to a trusted PowerShell executable,
canonical scripts, and working directory; validates before replacement; does not
launch the app or write machine-wide state; and never uses
`-ExecutionPolicy Bypass` or changes execution policy. Concrete filenames and
shortcut mechanism remain CP127 decisions.

## Localization and bidirectional content

Prefer `i18next` plus `react-i18next`, subject to CP129 compatibility and
dependency-security review. The closed catalog is `en` and `he`, with English as
deterministic fallback.

- Persist only the non-sensitive language code. Validate it against the closed
  `en`/`he` catalog on both read and write. Invalid values or inaccessible storage
  fall back safely to English. Never persist scope, filters, content, identifiers,
  queries, navigation state, or any other application state.
- Typed complete resources must have identical keys and interpolation variables;
  missing keys/fallback in acceptance and unsafe rich text fail verification.
  Every untrusted interpolation value renders as inert text. Raw HTML translation
  rendering, `dangerouslySetInnerHTML`, and equivalent injection mechanisms are
  prohibited.
- Set root `lang` and `dir` atomically. Use native `Intl` with explicit locale and
  existing domain timezone semantics.
- Use logical CSS properties and intentional mirroring. Do not mirror universal
  symbols, media, code, identifiers, or chronology.
- Isolate untrusted and mixed-direction content with `dir="auto"`/bidi isolation.
  UUIDs, hashes, paths, provider/model/registry/API values and timestamps retain
  original bytes and LTR isolation.
- Localize labels, errors, status/empty/loading states, focus targets, accessible
  names, and live announcements. Preserve all API, database, provenance,
  provider, model, registry and stored user-content values.
- Never translate, transliterate, normalize, or rewrite stored content.

Installed-browser acceptance covers en/LTR and he/RTL, keyboard/screen-reader
semantics, mixed Hebrew/English/numbers/UUIDs, overflow, focus, zoom, and reload.
A separate versioned Hebrew/mixed retrieval corpus reports lexical, semantic and
hybrid quality by slice. No retrieval algorithm/model/weight/normalization change
is allowed without measured evidence and separate approval.

## Capture usability contract

After save, Quick Capture shows the exact Project or Unassigned scope and exactly
**Open saved Capture**, **Capture another**, and **Close**. Open navigates with
the returned UUID and scope in memory-only transient state. Inbox authoritatively
re-fetches that exact scoped identity; it never trusts payload content or uses a
global lookup. It clears incompatible state/search/cursor filters, selects
`pending` only as needed, fences/aborts stale requests, and focuses the exact
detail or safe error. Capture another resets content and idempotency identity
while visibly retaining scope. Close returns focus to the launcher. All outcomes
have localized accessible announcements.

CAP01-CAP18, inert rendering, exact scope, bounded queries, revision conflicts,
and immutable Source provenance remain. There is no global Capture scope or
sensitive browser persistence.

## Tasks boundary reserved for CP134

Manual Tasks are first class and require no artificial Source. Candidate product
fields are bounded title/details, lifecycle, priority, optional due semantics,
exact Project or explicit-unassigned scope, revision/timestamps, and provenance.
CP134 owns final schema, lifecycle, API, locking, filters/pagination, due/timezone,
reassignment, export/backup, migration and threat decisions.

A processed Capture already has one immutable Source binding and frozen scope.
Two alternatives remain open:

1. **Atomic Source-backed conversion:** lock the exact pending Capture; create
   audited Source, Task and immutable links; advance Capture only if all commit.
2. **Explicit staged workflow:** use the existing Capture-to-Source transaction,
   then explicitly create a Task from the processed Capture/Source under a unique
   provenance key. This exposes an intentional intermediate state.

CP134 must compare transaction boundaries, locks, idempotency/duplicates, rollback
and ambiguous outcomes, partial failure, exact scope, reassignment, deletion/
closure, and immutable provenance before selection. Capture-derived Task scope
cannot diverge from frozen Capture/Source scope by default.

## Personal Command Center boundary

The first dashboard is deterministic and read-only. It composes bounded Task,
Calendar, Capture, Proposal, Notification and Project summaries. Displayed
actions reuse each domain's authoritative exact-scope API; there is no generic
dashboard mutation.

Personal aggregation is a closed application-owned composition, not null/global
scope. Each family has an explicit projection, fixed ordering, bounded query and
count ceiling, and safe partial-failure state. Project and explicit-unassigned
remain distinguishable.

The dashboard captures one validated IANA timezone for presentation; instants
remain UTC. One captured `now` defines Today as the half-open interval from local
midnight to the next local midnight in that timezone, converted with timezone-
aware rules; a local day is not assumed to be 24 hours. An instant-based due Task
is Today when its due instant lies in that interval. An incomplete instant-based
Task is Overdue when its due instant is strictly before captured `now`; therefore
Today and Overdue may overlap, and the UI discloses that overlap.

Date-only Tasks remain a CP134 decision. Until then, presentation treats a date
only as a local calendar date and never fabricates a UTC-midnight instant. It does not calculate or display date-only overdue status until CP134 approves authoritative semantics.

Calendar items retain native current/stale state and show the authoritative
snapshot or observation as-of time, last successful refresh where available,
unknown/unavailable freshness otherwise, and section-level partial failure.
`current` reconciliation state never claims real-time freshness. Every section
distinguishes unavailable, empty, and degraded results. Lists use deterministic
keysets or fixed top-N. Per-family and total ceilings/time budgets prevent N+1 or
unbounded work, and failure is never fabricated as zero.

Composition performs no model, provider, embedding, credential resolution,
refresh, scheduler, external request, or application-domain mutation.

## Independently reviewable sequence

| CP | Scope and dependencies | Acceptance | Planned verification | Explicit exclusions |
|---|---|---|---|---|
| 125 | Backend extraction taxonomy, timeout/cancellation semantics and authorized exact-run reconciliation; depends on CP124. | Identity, Source authority, validation, evidence and review remain intact; ambiguity never retries; output is content-free. Authorized exact-scope and legacy Source reconciliation remains available. Run UUID, document, Source, operation-token, scope, provider, model, prompt-version, or input-identity substitution returns no protected projection, invokes no provider, and changes no application data. | Focused unit/contract tests plus PostgreSQL integration and concurrency/fault tests with fake providers; existing extraction security and omission regressions. Negative evidence covers Project-to-Project, Project-to-Unassigned, Unassigned-to-Project, omitted/incorrect capture-bound scope, every identity/token substitution, and mismatched provider/model/prompt/input; positive evidence covers exact-scope and authorized legacy Source behavior. | Live/paid call, model change, frontend, launcher. |
| 126-A | Product-owner-prioritized modern UI/UX redesign of the existing frontend; depends on the CP125 baseline and preserves all backend/domain contracts. | Seven-area grouped shell, action-oriented Home, shared light/dark responsive design system, persistent Capture and navigation-only Ctrl+K palette preserve every existing route and capability. Stops for product-owner visual review. | Focused frontend component/request/accessibility tests, lint, TypeScript, production build, and desktop/tablet/mobile browser inspection where available. | Extraction reliability behavior, new backend capability, Tasks, automatic AI action, Command Center. |
| 126-B | Extraction frontend wait, local cancel UX, bounded reconciliation and joined acceptance; depends on approved CP126-A and CP125. | Generic five-second timeout no longer governs; timeout/cancel/reload/stale/terminal and pre-run-UUID ambiguity pass. | Frontend component/request tests and fake-boundary real-route acceptance; no live provider. | Automatic retry, live provider. |
| 127 | Start/stop/shortcuts, lock/manifest/bookkeeping, readiness, rollback and sanitized logs; depends on CP124. | Clean/duplicate/stale/interrupted/partial/PID-reuse/restart scenarios pass and reused services/volume are preserved. | Focused PowerShell 5.1 process-ownership, manifest-integrity, database-identity and negative port/service tests. | Install, migration, scheduler, provider call. |
| 128 | Launcher adversarial security and installed acceptance; depends on CP127. | No unrelated/non-owned process is stopped; browser is readiness-gated; retention is exact-owned. | PowerShell 5.1 adversarial ownership tests and installed-browser start/stop/shortcut acceptance, including interruption and launcher restart. | Product features/background service. |
| 129 | i18n dependency review, typed en/he catalog, preference, document direction, Intl/logical CSS/bidi primitives; depends on CP128 baseline. | Compatibility/security, closed preference and inert interpolation contracts pass. | Dependency audit plus focused unit, catalog completeness/interpolation and frontend component tests; unsafe rendering omission scan. | Complete translation, retrieval change. |
| 130 | Translate all routes/status/errors/accessibility and complete RTL; depends on CP129. | Static and component coverage passes in both languages with original bytes preserved. | Frontend component/request/accessibility tests in en/he, translation completeness, bidi hostile corpus and machine-identifier regression checks. | Retrieval tuning/new domain behavior. |
| 131 | Installed-browser en/he and separate Hebrew/mixed retrieval gates; depends on CP130. | Approved accessibility/direction journeys and predeclared language-slice thresholds pass. | Installed-browser English/Hebrew acceptance plus versioned lexical/semantic/hybrid Hebrew and mixed-language retrieval evaluation. | Algorithm/model tuning. |
| 132 | Capture confirmation actions, authoritative navigation, filter reconciliation, fencing/focus; depends on CP131 and CAP01-CAP18. | Exact UUID/scope, three actions, stale responses and hostile bidi cases pass. | Focused frontend component/request tests and existing CAP01-CAP18 security/omission regressions. | Schema/API/global scope/persistence change. |
| 133 | Joined installed-browser Capture usability acceptance; depends on CP132. | CAP01-CAP18 and en/he keyboard/accessibility journeys pass. | Installed-browser joined Capture journey plus existing real-route/PostgreSQL Capture acceptance and manifest integrity. | Tasks/Source invariant change. |
| 134 | Select and fully specify Task architecture; depends on CP133. | Independent review closes schema/lifecycle/conversion/time/export/threat decisions. | Documentation link/consistency/threat traceability review only; no executable or destructive tests. | Executable code or migration. |
| 135 | Approved Task persistence and exact-scope API; depends on approved CP134. | PostgreSQL identity, locking, idempotency, bounds, provenance, rollback and pagination pass. | Focused unit/contract tests plus separately authorized PostgreSQL integration, concurrency, migration and export/omission checks. | Frontend/dashboard. |
| 136 | Task frontend and approved Capture workflow; depends on CP135. | Scope/lifecycle/filter/due/priority/conflict/duplicate/provenance and en/he UX pass. | Frontend component/request tests plus real-route/PostgreSQL conversion concurrency and rollback acceptance when separately authorized. | Dashboard/automation. |
| 137 | Deterministic read-only Command Center; depends on CP136 and existing domain APIs. | No scope widening; Today/overdue/freshness/pagination/bounds/partial failures and zero-side-effect composition pass. | Focused unit/contract/frontend tests, PostgreSQL bounded-query integration, fault injection, and provider/credential/scheduler/network/mutation omission checks. | Generic mutation or new authority. |
| 138 | Closed V1.8 security/evaluation manifest; depends on CP125-CP137. | Unique selectors map V18-01-V18-18 and hostile/concurrency/fault/privacy/authority/protected-domain evidence passes. | Manifest-integrity gate, existing security regressions, executable threat/negative/omission checks and protected-domain snapshots. Extraction reconciliation security evidence repeats all run/document/Source/operation-token/scope/provider/model/prompt/input substitution and cross-scope denials, proves no projection/provider/data change on denial, and proves authorized exact-scope and legacy Source access remains available. | Features except separately approved remediation. |
| 139 | Joined installed local journey through launch, language, Capture, Task, dashboard, fake provider, restart/shutdown; depends on CP138. | Real routes/services/PostgreSQL/browser pass without live provider or unauthorized destructive work. | Joined installed-browser acceptance with real application routes/services/PostgreSQL, fake provider, restart persistence and exact-owned shutdown. | Publication/new capability. |
| 140 | Dependency, clean-install, backup/recovery, documentation and release hardening; depends on CP139. | Local approval requires all authorized gates green and release evidence complete; commit and exact push CI occur only afterward under the normal lifecycle. | Clean installation, dependency audit, full authorized verification, backup/recovery, docs/link/privacy/export checks, then post-commit exact push CI; publication remains a separate decision. | Tag/release publication and post-V1.8 work. |

Each checkpoint obtains its own approval before implementation and its own
explicit authorization before any destructive test. This architecture grants no
destructive-test authority. Local verification and human approval precede commit;
exact push CI can verify only a committed checkpoint; publication is always a
separate later decision.

## Explicit exclusions

No cloud/multi-user/mobile boundary, provider/model replacement, automatic Task
creation, external task/calendar write, global Capture/Task scope, unmeasured
retrieval change, background provider verification, automatic install/migration/
scheduler, Approval execution, Tool Registry expansion, autonomous Agent/
Automation behavior, destructive database action, or export encryption redesign.
