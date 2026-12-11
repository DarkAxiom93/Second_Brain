# Checkpoint 127 Report

## Status

Independent product-owner source review reopened CP127 after identifying
additional blocking lifecycle, service-identity, shutdown-interruption, and
behavioral-evidence gaps. Corrections are in progress; CP127 is not yet ready for
Full verification.
Resumed on 2026-12-09 from an interrupted Codex session. CP126 is
closed at approved baseline `2aef8df6c7de0d277ebd1d276e69dfd7c684e50c` (push CI
#102 succeeded). Full verification has not been run and remains deferred until
consolidated review.

## Recovered repository and runtime state

- Branch: `main`; HEAD exactly matches the approved baseline; index is clean.
- Existing unstaged CP127 work changes `.gitignore`, `scripts/start-api.ps1`, and
  `scripts/frontend-dev.ps1`, and adds `scripts/Launcher.Common.psm1`,
  `scripts/start-second-brain.ps1`, `scripts/stop-second-brain.ps1`,
  `scripts/install-desktop-shortcuts.ps1`, and
  `tests/test_windows_launcher.py`.
- No pre-existing `docs/checkpoint-127-report.md` was present.
- No `.second-brain-runtime` directory, launcher manifest, startup bookkeeping,
  launcher lock, or launcher-owned logs currently exist.
- Ports 8000 and 5173 are not listening. Port 5433 is bound on loopback by the
  Docker backend.
- Docker Desktop is running. The exact Compose `db` service is running and
  healthy as container `second-brain-db-1`, created before CP127 work, with the
  expected named volume and `127.0.0.1:5433` publication. It is pre-existing and
  must not acquire launcher shutdown ownership merely from health or identity.
- No Second Brain API/frontend process was observed. Unrelated Node processes
  for another repository and Docker/terminal processes are running and must be
  preserved.
- No interrupted launcher startup/shutdown artifact exists, so no termination or
  cleanup authority can be inferred. No process was stopped and no container was
  changed during recovery.

## Recovered implementation assessment

The interrupted session produced an initial launcher module, Start/Stop/shortcut
scripts, nonce parameters on the existing API/frontend scripts, runtime ignore,
and a focused test module. The implementation already attempts exclusive locking,
atomic JSON publication, process evidence, exact database checks, readiness,
rollback, safe log allowlisting, and shortcut `-WhatIf` support.

This work is not yet accepted or fully verified. Initial inspection identified
areas requiring detailed contract review: complete four-category classification,
generation-fenced pre/post-create recovery, independently verifiable ownership
after launcher exit, process-tree/port/probe binding, reused-service behavior,
shutdown partial-failure ordering, database ownership fencing, and adequate
behavioral (not source-text-only) focused coverage.

## Completed implementation

- Canonical non-reparse repository validation, PowerShell 5.1/Python 3.12 and
  installed dependency prerequisites, explicit bounded Docker Desktop opt-in.
- Exclusive repository-local Start/Stop lock held across inspection, decisions,
  ownership publication, shutdown, and retention.
- Closed four-category classification for database, API, and frontend, with
  healthy reuse never acquiring termination authority.
- Same-directory exclusive temporary publication, flush, parse validation,
  atomic replace with an exact transient backup, and bounded fail-closed reads.
- Generation-fenced pre/post-process bookkeeping and exact pending-process
  recovery using nonce, repository fingerprint, script, role, port, and
  generation. Incomplete or multiple matches preserve evidence and refuse.
- Persisted process ownership binds PID, creation time, executable, recorded
  parent, nonce, repository fingerprint, canonical launcher script, role,
  generation, descendant-owned loopback listener, and direct/proxied probes.
- Exact Compose project/service/working-directory/image/named-volume/loopback
  publication checks plus parsed and live database identity.
- Clean and duplicate startup, partial rollback of current-launch children only,
  all-authority-before-mutation Stop, bounded graceful/fallback tree shutdown,
  database start-ownership fencing, and preservation of reused services.
- Fixed per-launch sanitized status summaries only; no redirected subprocess
  output. Retention accepts only exact manifest/nonce-owned closed files.
- Explicit current-user WScript Start/Stop shortcut installation with pre-existing
  target validation, trusted PowerShell, canonical scripts/working directory,
  no execution-policy change, and safe `-WhatIf` preview.
- README and scripts guide operator commands were updated.

## Safety and ownership invariants

- PID, process name, port occupancy, or a healthy probe alone never grants
  termination authority.
- Uncertain, malformed, substituted, stale, or incomplete ownership refuses and
  preserves evidence.
- Reused services, unrelated processes, Docker Desktop, the database container,
  and its named volume are preserved unless exact approved ownership is proven.
- Startup rollback and Stop may affect only exact nonce-owned, fully verified
  processes; PostgreSQL may be stopped only if the same launch proved it changed
  that exact existing container from stopped to running.
- No dependency installation, migration, provider request, destructive database
  operation, container recreation, volume deletion, or actual shortcut install is
  authorized.

## Verification evidence

No prior focused test result was reusable: the interrupted session left no report
or durable result record. The recovered focused suite initially produced 11
passes and 8 setup errors because the host default pytest temp root was
inaccessible. Re-running with a repository-local `--basetemp` after implementation
correction produced `19 passed`.

Live focused evidence (no browser, provider, migration, destructive database
operation, container recreation, or shortcut installation):

- Exact Compose label/image/working-directory/volume/loopback-port inspection and
  parsed plus live `current_database()` identity passed for `second_brain`.
- Clean `start-second-brain.ps1 -NoBrowser` passed. It classified the already
  running database as `healthy_reused`, and created exact-owned API and frontend
  processes.
- Duplicate Start passed as a no-op with independently verified persisted
  ownership. The manifest was `ready`, generation 7, with exactly three service
  classifications, two process records, two allowlisted logs, and no startup
  bookkeeping residue.
- Stop passed. It removed only the exact-owned API/frontend trees and exact-owned
  logs/manifest. Port 5433 and the pre-existing healthy database remained running;
  ports 8000 and 5173 were closed. Only the zero-length lock file remained.
- Actual Desktop shortcuts were not installed.

Two blocking defects discovered by the live exercise were corrected: Windows
native Python `-c` quote loss was replaced with stdin/version-safe invocation,
and atomic replacement now uses and removes an exact same-directory backup path
required by this Windows/.NET runtime.

Final focused selectors and results:

- Windows PowerShell 5.1 parser over all six affected `.ps1`/`.psm1` files:
  passed.
- Initial pre-review `pytest tests/test_windows_launcher.py`: 20 passed. This included lock
  contention, atomic publication, repository substitution, malformed state,
  PID/creation substitution, generation-fenced pending recovery, classification,
  browser gating, rollback, repeated Stop, database identity contract, sanitized
  logs/retention, shortcut `-WhatIf`, and secret/content omission.
- Final consolidated rerun `pytest tests/test_windows_launcher.py
  tests/test_powershell_process.py`: 30 passed in 21.50 seconds (26 launcher
  selectors and 4 supporting PowerShell-capture selectors).
- `ruff check tests/test_windows_launcher.py tests/test_powershell_process.py`:
  passed.
- `ruff format --check tests/test_windows_launcher.py
  tests/test_powershell_process.py`: passed.
- Windows PowerShell 5.1 parser rerun after the final race corrections: passed
  for all six affected PowerShell source files.
- `git diff --check`: passed (Git emitted only existing line-ending conversion
  notices).
- Final live clean Start, duplicate Start, and Stop passed after all ownership
  hardening. Only port 5433 remained; the exact pre-existing database stayed
  healthy. No manifest, startup record, owned log, API listener, or frontend
  listener remained. The inert zero-length lock file remains by design.
- Final state inspection confirmed both Desktop shortcuts absent, no startup or
  manifest file, no owned log, no API/frontend listener, and only the unchanged
  zero-length launcher lock plus reused database listener.

## Exact changed paths

- `.gitignore`
- `README.md`
- `docs/checkpoint-127-report.md`
- `scripts/README.md`
- `scripts/Launcher.Common.psm1`
- `scripts/frontend-dev.ps1`
- `scripts/install-desktop-shortcuts.ps1`
- `scripts/start-api.ps1`
- `scripts/start-second-brain.ps1`
- `scripts/stop-second-brain.ps1`
- `tests/test_windows_launcher.py`

## Remaining work and limitations

- Consolidated safety review is complete. Full verification remains the next
  separately authorized gate and has not been run.
- CP128 owns broader adversarial launcher security and installed acceptance,
  including actual installed-shortcut and installed-browser journeys. None was
  performed here.
- The final live exercise reused the already-running exact development database;
  the stopped-to-started database ownership branch is covered structurally and by
  identity/fencing tests but was not exercised by stopping the development
  database, because CP127 granted no speculative or destructive cleanup authority.
- No shortcut was installed, no browser was opened, and no commit, push, PR, or
  CP128 work was performed.

## Consolidated review findings (2026-12-09)

Confirmed blocking findings from complete source/test review:

1. Database ownership journaling occurs only after `docker start` and live
   identity verification. Interruption after starting the exact stopped container
   but before publication can later misclassify it as healthy reuse and lose the
   launch generation's stop/rollback authority. Database intent and exact
   pre-start container identity must be durably generation-fenced before start.
2. Atomic JSON publication parses the temporary file and checks only `version`;
   it does not validate the complete startup/manifest value before replace as the
   architecture requires. A closed state-schema validator is required.
3. Normal Stop calls `Stop-Process` as its first request. On Windows this is
   termination, not a graceful console shutdown request. A bounded graceful
   mechanism must be attempted first, with forced termination limited to the
   already verified owned tree.
4. Shortcut validation and replacement happen one entry at a time. A valid Start
   shortcut can be modified before a later unrelated Stop shortcut is discovered,
   and the validated target can change between validation and `Move-Item -Force`.
   Both targets require a read-only preflight before any write plus exact
   change-detection immediately before atomic replacement/refusal.
5. Existing tests over-rely on source-string assertions for rollback, Stop,
   readiness, and shortcut safety. Deterministic controlled-process and
   filesystem fixtures are required for the corrected boundaries.

Additional review observations to resolve or document:

- An interrupted pre-create record with zero matching process currently refuses
  forever even when the durable generation proves the process was never created;
  the correction must distinguish safe pre-create continuation from ambiguous
  create-call interruption without guessing.
- Recovered children have the original launcher parent PID, so current-launch
  rollback deliberately refuses them. Recovery must either complete safely or
  retain evidence; it must not silently claim complete rollback.
- The existing stopped-to-running database path has no live acceptance evidence
  and will remain fixture-only in CP127 because stopping the development database
  is not authorized.

No runtime service or Desktop state was changed during this review finding pass.
The next concrete action is to implement database intent fencing and complete
state validation, then add controlled fixtures before addressing graceful Stop
and shortcut replacement.

### Consolidated correction milestone

The blocking findings above have been corrected in the worktree:

- Exact database container identity and a `database_start_pending` intent are now
  atomically published before `docker start`. Recovery accepts only that exact
  generation/container and otherwise preserves evidence and refuses. The
  development database was not stopped to exercise this path.
- Startup publication now uses a closed complete-value validator before writing
  and again after serialization. It validates exact repository/nonce/generation,
  typed database flags, service uniqueness/classification, typed process fields,
  pending phase/status, direct runtime-owned logs, and complete ready state.
- Process creation has distinct `prepared` and `launching` generations. A crash in
  `prepared` is safely continuable; a `launching` generation recovers only one
  exact nonce/fingerprint/canonical-role-script process and otherwise refuses.
- Persisted process verification now binds each role to the trusted
  `powershell.exe` and exact canonical repository script, in addition to PID,
  creation time, recorded parent, nonce, repository fingerprint, generation,
  descendant-owned loopback port, and role probes. Wildcard command-line matching
  was replaced with ordinal substring matching.
- Normal Stop now attempts `CloseMainWindow`, waits a bound, and only then forces
  the previously captured exact tree. Descendant executable/creation identities
  and root evidence are rechecked immediately before forced termination to fence
  PID reuse.
- Duplicate Start atomically changes exact-owned service decisions from
  `created_current` to `previously_owned`. A manifest-publication interruption can
  remove startup bookkeeping only when the startup record is the exact verified
  predecessor of the ready manifest.
- Empty-start recovery now removes only generation 1 `starting` evidence with no
  database intent, pending creation, service, process, or log. It cannot discard
  a journaled database start.
- Runtime state and lock targets reject reparse points.
- Shortcut installation now performs read-only preflight of both destinations
  before any write, rejects directories/reparse points/unrelated shortcuts,
  hashes existing exact shortcuts for change detection, publishes with atomic
  replace (or exclusive move for absent targets), validates the result, and can
  restore the prior exact shortcut if publication validation fails.

New/strengthened deterministic evidence covers complete-state replacement
refusal with preservation, exact current-launch fallback while an unrelated
process survives, database-intent-before-start ordering, and graceful-before-
force ordering. That intermediate correction pass reported 24 passing launcher
tests; the final consolidated result is recorded above.

### Partial-shutdown race correction

The first corrected live Stop exposed two process-exit races during the bounded
fallback: a descendant could disappear between CIM queries, and an exact root
could exit between final identity verification and an ID-based forced call. The
first run stopped the frontend and preserved the manifest/API; independent
reverification proved the remaining API's full ownership before any further
action. The corrections now:

- distinguish an exited process from a still-live process with unavailable or
  changed identity;
- force only through the already-open exact `System.Diagnostics.Process` object,
  so a reused PID cannot retarget the fallback;
- accept a structurally exact partial-shutdown manifest only when each recorded
  absent root also has no listener and no successful role probe; and
- permit a later Stop to finish exact-owned retention after a safe partial Stop.

The preserved partial state was then completed through the corrected Stop path;
only the reused database remained. A subsequent clean Start, duplicate Start,
and Stop completed successfully with ports 8000/5173 closed and port 5433 still
bound to the unchanged reused database.

## Ownership decision table

| Observed service state | Classification | Start behavior | Stop/rollback authority |
|---|---|---|---|
| Exact service created by the active nonce/generation and fully journaled | `created_current` | Continue only after exact readiness and ownership verification | Exact current-launch tree only; database only when the fenced launch changed the exact container from stopped to running |
| Exact persisted nonce/generation independently reverified after launcher exit/recovery | `previously_owned` | Recover/duplicate safely; atomically persist the updated decision | Exact verified tree; database only when persisted fenced start ownership is true |
| Healthy pre-existing service accepted for reuse | `healthy_reused` | Reuse without ownership transfer | None; always preserved |
| Occupied, unhealthy, malformed, substituted, conflicting, multiple-match, or otherwise uncertain state | `unrelated_ambiguous` | Persist safe evidence where available and refuse | None; evidence is retained |

No decision derives termination authority from PID, name, listener, or probe
alone. Process authority combines canonical repository/role script, trusted
PowerShell executable, PID and creation time, recorded parent/tree, nonce,
repository fingerprint, generation, descendant-owned loopback port, and role
probe. A missing recorded root is accepted during partial-Stop recovery only when
its listener and probe are also absent.

## Requirement-to-evidence traceability

| CP127 requirement | Implementation boundary | Focused evidence and evidence type |
|---|---|---|
| Canonical repository/runtime safety | `Get-LauncherContext`, `Assert-NoReparseAncestors`, `Assert-RuntimeTarget` | `test_repository_identity_rejects_missing_markers`, `test_substituted_repository_fingerprint_fails_closed` (deterministic filesystem/PowerShell fixtures); parser selector |
| Exclusive per-repository operation | `Enter-LauncherLock`; Start/Stop acquire before inspection and hold through publication/retention | `test_lock_contention_refuses_second_owner` (actual competing Windows file handles) |
| Closed four-category classification | `Add-ServiceClassification`, ready-state/manifest validators, duplicate/recovery reclassification | `test_start_encodes_all_four_service_classifications` (contract inspection); live duplicate Start proved `previously_owned` for API/frontend and `healthy_reused` for database |
| Complete atomic manifest/state publication | `Test-LauncherStateValue`, `Write-LauncherJsonAtomic` | `test_atomic_publication_is_exclusive_validated_and_recoverable`, `test_atomic_publication_rejects_incomplete_replacement_and_preserves_state`, malformed-state selector (deterministic filesystem fixtures) |
| Generation-fenced interruption recovery | `prepared`/`launching` pending records, `Resolve-PendingProcess`, exact predecessor recovery | `test_generation_fenced_pending_creation_recovers_exact_nonce_process` (actual controlled Windows process); interrupted-start contract selector; live manifest/startup publication ordering exercised in normal flow |
| Database start interruption fencing | `database_start_pending` record before `docker start`; exact-ID recovery/promotion | `test_database_start_intent_is_published_before_docker_start` (ordering inspection), `test_database_start_intent_round_trips_as_typed_generation_fence` (deterministic state fixture). Stopped-to-running live acceptance is explicitly not claimed |
| Independent ownership after launcher exit and PID reuse resistance | `Test-ProcessEvidence`, `Test-ManifestOwnership`, role-to-canonical-script binding, tree/port checks | owned-process and PID-substitution selectors plus `test_current_launch_fallback_terminates_only_exact_direct_child` (actual controlled Windows processes); live duplicate Start/Stop after original Start exited |
| Graceful request and narrow fallback | `Stop-VerifiedProcessTree` (`CloseMainWindow`, bounded wait, exact process-object fallback, creation/executable recheck) | graceful-order selector, exact-child fallback selector, PID-substitution selector (source ordering plus controlled processes); final live Stop |
| Partial Stop recovery | `Test-ManifestStopAuthority`, absent-root listener/probe checks | `test_partial_shutdown_manifest_allows_only_absent_roots_and_closed_ports` (deterministic state fixture); observed and corrected live exit-race continuation |
| Exact-owned rollback/reused preservation | Start catch with `-CurrentLaunch`; exact database ID/start flag fence | rollback selector (contract inspection), exact-child controlled process selector; live database reuse remained running through every Stop |
| Parsed/live database and container identity | `Assert-DatabaseIdentity`, `Get-DatabaseContainerIdentity` | database identity selector (contract inspection); live parsed URL, `current_database()`, Compose labels/image/working directory/volume/loopback publication passed without mutation |
| Direct/proxied readiness and browser gate | `Wait-HttpProbe` and final ready publication before `Start-Process` URL | browser-gate selector (contract inspection); live `-NoBrowser` Start verified both routes. Installed-browser acceptance remains CP128 |
| Shortcut safety | two-target preflight, trusted PowerShell/canonical scripts, exact hash change fence, atomic replace/exclusive create, result validation/restore | shortcut contract selector and `-WhatIf` selector (deterministic inspection/non-writing execution). Actual Desktop installation remains CP128 and was not performed |
| Sanitized diagnostics/exact retention | fixed local status lines; nonce/role filename allowlist; no subprocess redirection | sanitized-log, foreign-retention, and source-omission selectors (deterministic fixtures/inspection); live exact logs removed after Stop |

`tests/test_powershell_process.py` remains supporting evidence for stable isolated
PowerShell capture: real exit/stream preservation, one-launch file ownership,
concurrent distinct capture paths, and omission of sensitive arguments from
helper failures. These tests do not substitute for launcher ownership evidence.

## Deferred CP128 evidence

CP128 still owns adversarial installed acceptance: actual per-user shortcut
creation/update, installed default-browser opening and gating, broader hostile
process/port substitution, and installed interruption/restart journeys. CP127's
controlled fixtures and non-browser live reuse path establish implementation
readiness but do not claim those installed acceptance results.

## Optional non-blocking hardening

- CP128 may inject real launcher termination at each durable boundary (database
  intent, process `prepared`, process `launching`, post-process evidence, manifest
  publication) to complement CP127's deterministic state/process fixtures.
- CP128 may make the two-shortcut installation set transactionally reversible as
  a pair under an adversarial concurrent Desktop writer. CP127 already preflights
  both destinations and never overwrites a target that changed after validation;
  therefore this is availability/partial-install hardening, not unrelated-file
  overwrite authority.
- Stop could reduce latency when recovering a manifest whose roots and listeners
  are already absent by using a shorter negative-probe path. The current bounded
  checks are safe and intentionally conservative.

## Portable consolidated review copy

A portable copy was created outside the repository at the Desktop sibling
directory `cp127-consolidated-review-20261209`. It contains only this report,
the six affected launcher/child PowerShell sources, the scripts guide, root
README, the launcher tests, the supporting PowerShell process tests, and their
capture helper. It excludes `.second-brain-runtime`, manifests, startup records,
locks, logs, environment files, credentials, caches, database data, and other
personal/runtime state. The destination was created new and no existing portable
copy was overwritten.

## Next concrete action

Correct the independent-review blockers with deterministic Docker/HTTP/process
fixtures, rerun focused verification, refresh this report and the portable copy,
and only then reassess readiness. Full and CP128 remain deferred.

## Independent review blockers (second review pass)

The product-owner review of the portable package identified these still-open
blocking groups:

1. stopped PostgreSQL discovery must use all Compose containers, distinguish
   configured from live published bindings, and refuse zero/multiple/canonical-
   identity mismatches without creation;
2. database shutdown authority must bind the exact pre/post container lifecycle
   (including Docker start identity), never infer ownership from a same-ID
   running container after interruption, and revalidate that lifecycle before
   rollback/Stop;
3. HTTP 200 is insufficient service identity: readiness must reject redirects,
   wrong JSON/HTML, wildcard/conflicting listeners, and unrelated processes, and
   every Start path must revalidate database/API/frontend identity;
4. process ancestry and shutdown must use creation-consistent identities and
   exact process handles, journal enough tree evidence for interrupted shutdown,
   verify exit/listener closure before retention, and isolate browser-launch
   failure from already-published service ownership; and
5. the corresponding source-string checks must be replaced or supplemented by
   controlled Docker, HTTP, filesystem, and Windows-process behavior.

The already-running development database remains read-only/reused evidence only;
its stopped-to-running lifecycle will not be exercised. No Desktop shortcut,
provider, migration, dependency, commit, push, or CP128 action is authorized.

### Resume progress and continuation (2026-12-09)

The current worktree now discovers `docker compose ps --all -q db`, rejects zero
or multiple matches, checks exact Compose labels/image/volume and configured
loopback binding for stopped containers, and checks the live published binding
when running. Deterministic fake Docker tests cover stopped discovery, absent,
multiple and invalid binding cases.

Database state now records pre-start and post-start timestamps and restart count.
An interrupted intent with an already-running container refuses ownership; Stop
and rollback recheck the recorded lifecycle. The stopped-to-running branch has
fixture coverage only. A concurrent external Docker start during the direct
`docker start` call remains a lifecycle attribution ambiguity to resolve before
READY.

Direct readiness requires exact `{"status":"ready"}` JSON without redirects;
frontend readiness requires the expected HTML shell and proxied JSON. Listener
inspection includes wildcard/conflicting bindings, and reuse requires canonical
script ancestry. Controlled HTTP tests cover incorrect shapes, redirects,
unrelated responders and wildcard binding. Running-database live Start, duplicate
Start, and Stop passed after these changes, with the database preserved.

Stop now journals process-tree nodes before shutdown, validates creation-time
ancestry, uses exact process handles for graceful request/fallback, and checks
root/descendant exit plus port closure before retention. Browser opening is
isolated from published ownership. More behavioral interruption and descendant
tests remain to be added; a brittle experimental positive reuse fixture was
removed, while the live owned Start/duplicate/Stop and unrelated-responder
fixture remain valid evidence.

Latest affected run before that fixture removal: 32 passed, 1 failing fixture
after updating two stale source-string assertions. Final focused tests and
PowerShell parsing remain to rerun. Next action: close database transition
attribution and add process interruption regressions, then rerun focused checks
and refresh the portable review copy. Full remains deferred.

### Latest continuation result

- Stopped discovery: `test_stopped_database_container_is_discovered_with_configured_binding`, `test_database_container_discovery_refuses_absent_and_multiple`, and `test_database_container_discovery_refuses_invalid_configured_or_published_binding` pass with fake Docker output. No development database transition was performed.
- Lifecycle: `test_database_lifecycle_transition_rejects_external_start_and_restart` and `test_database_start_intent_round_trips_as_typed_generation_fence` pass. A second pre-start snapshot and durable `start_call_utc` narrow the attribution interval. **Blocking:** a concurrent external start inside the actual Docker call still cannot be excluded from timestamp/ID evidence alone. The same-container transition must remain non-owned when attribution is uncertain; this needs a stronger independently verifiable start event before Stop can be authorized.
- Service identity: controlled exact JSON, redirect, frontend HTML/proxy, wildcard listener, and unrelated responder tests pass. Live Start, duplicate Start and Stop passed on the already running, reused database after readiness changes. The removed experimental positive fixture never produced valid evidence and is not counted.
- Process interruption: tree journals and exact handles are implemented; `test_stale_parent_edge_and_orphaned_descendant_refuse_tree_completion` and `test_browser_failure_returns_safe_outcome_without_terminating_services` pass. **Blocking:** there is not yet a controlled interruption test proving an owned descendant that outlives its root retains the manifest and can later be safely reconciled. Current evidence is insufficient for the independent review requirement.
- Last complete affected launcher run: `34 passed in 31.69s`; the two subsequent focused regressions: `2 passed in 1.14s`. Ruff check passed. Full and stopped-to-running live acceptance remain unrun.

Current verdict is BLOCKED on the two exact evidence/ownership gaps above. Next action: design a fail-closed database start attribution proof and a controlled root-exit/descendant-survival test; rerun the affected selector set and PowerShell parser, then refresh the portable review package. No runtime manifest or service from these fixtures is retained.

### Final two-blocker resolution

The approved contract grants database shutdown only on proved launcher causation. Docker container ID, start timestamps, restart count and successful `docker start` do not prove causation when an external actor may start the same container concurrently. No additional verifiable ownership protocol exists in this checkpoint. Start therefore keeps exact stopped-container discovery, pre/post identity and readiness checks, but classifies a newly running database as `healthy_reused` with `owned_start=false`. Rollback and Stop never stop it. An interrupted intent that finds the container already running refuses and preserves evidence. Previously recorded `owned_start=true` evidence also refuses database shutdown, rather than treating legacy timestamps as authority. Operational limitation: after starting a previously stopped container, the launcher leaves it running on later Stop or partial failure. The operator must manage that container separately; no automatic cleanup is attempted.

`test_database_shutdown_authority_refuses_same_container_timestamp_evidence` proves a forged same-ID/timestamp ownership record cannot grant shutdown authority. The stopped-discovery and lifecycle fixture selectors above remain green. No stopped development database was touched.

`test_orphaned_exact_descendant_is_stopped_and_unrelated_process_survives` is a controlled Windows process-tree test. The root creates a child and exits; the child remains alive. Substituted child creation time causes a refusal while the child remains alive; restored journal evidence permits exact-handle shutdown and listener/exit verification. An unrelated sleeper survives. The tree journal remains in the manifest until successful shutdown; a failure retains that evidence.

Final affected result: `38 passed in 41.50s` for `tests/test_windows_launcher.py`. Windows PowerShell 5.1 parsing passed for the affected launcher module, Start and Stop scripts. Full was not run. These two safety contracts are satisfied with the explicit non-owned database limitation. Next action is the separately authorized Full verification gate; CP128 remains deferred.

### Final verification gate attempted (2026-12-09)

**Result: FAIL — Full was not started.** The CP127 final-gate instruction explicitly says CP126 destructive-test authorization has expired and requires fresh CP127 authorization before destructive test operations. `scripts/verify.ps1 -Mode Full` selects the complete pytest suite against `second_brain_test`; integration selectors including `tests/integration/test_migrations.py`, `test_memory_metadata_migration.py`, and `test_memory_expiration_migration.py` execute Alembic downgrades and test-data deletion. `docs/VERIFICATION.md` permits those operations only on the verified test database, but does not itself grant this checkpoint's expired destructive-test authorization. Running Full, or running it with database tests deselected, would violate the requested gate. Fresh authorization must specifically cover migration downgrade/upgrade and test-data cleanup confined to independently identity-verified `second_brain_test`. No development database operation is included in that request. Full backend and frontend counts: **not available**, because Full was not run. No skip or success claim is made for Full.

Safe verification completed on the unchanged CP127 implementation:

- `python -m pytest tests/test_windows_launcher.py tests/test_powershell_process.py -q`: **42 passed in 43.71s** (38 launcher tests and 4 supporting PowerShell process tests); zero failures, skips, or setup errors.
- Windows PowerShell 5.1 parser: **6 affected launcher/child files, 0 parse errors**.
- `python -m pip check`: no broken requirements; `ruff check .`: all checks passed; `ruff format --check .`: 540 files formatted; `mypy app`: no issues in 218 source files.
- `scripts/verify-frontend.ps1` separately: ESLint and TypeScript passed; Vitest **18 files, 208 tests passed** with no failures/skips; production Vite build passed (111 modules transformed). These are standalone frontend results, not Full results.
- Established `npm audit --audit-level=high`: **0 vulnerabilities**. `git diff --check`: exit 0 (only Git LF-to-CRLF notices).

Final read-only preflight: HEAD remains `2aef8df6c7de0d277ebd1d276e69dfd7c684e50c`; changed paths remain only `.gitignore`, `README.md`, `scripts/README.md`, `scripts/frontend-dev.ps1`, `scripts/start-api.ps1`, `docs/checkpoint-127-report.md`, `scripts/Launcher.Common.psm1`, `scripts/install-desktop-shortcuts.ps1`, `scripts/start-second-brain.ps1`, `scripts/stop-second-brain.ps1`, and `tests/test_windows_launcher.py`. The runtime directory contains only the zero-length `launcher.lock`; no API or frontend listener remains. Docker Compose still reports the existing `second-brain-db-1` running and healthy on `127.0.0.1:5433`, with its named volume present. No database start, stop, migration, data mutation, container/volume removal, shortcut installation, or provider call was performed in this gate.

The final launcher policy remains fail closed: a potentially raced PostgreSQL start never grants shutdown ownership; Stop and rollback preserve an uncertain database, and exact process identity is required before terminating launcher-owned processes. The documented operational limitation remains: a previously stopped database that the launcher starts is left running after Stop or rollback. **Next action:** obtain explicit authorization for the verified test-database destructive operations above, then run `scripts/verify.ps1 -Mode Full` once on this unchanged implementation. Do not approve CP127, stage, commit, push, or begin CP128 before that result.

### Authorized Full gate preflight (2026-12-09)

The operator subsequently authorized destructive verification only on `second_brain_test`, conditioned on parsed and live identity checks in the **same connection/Session before every destructive operation** and preservation of unrelated records. The existing integration tests do not uniformly satisfy that condition. For example, `tests/integration/test_memory_metadata_migration.py::test_metadata_migration_lifecycle_preserves_rows` executes unscoped `DELETE FROM memory_sources` and `DELETE FROM memories` inside `engine.begin()` without an identity check on that connection. `tests/integration/test_source_documents.py::test_document_chunk_storage_constraints_ordering_and_cascades` uses a separate earlier `verify_connected_test_database()` connection, then unscoped deletes on another connection. Similar unscoped deletes occur in `test_memory_embeddings.py`. `run_verified_alembic()` does bind its migration action to a verified same connection, but it does not repair these independent cleanup paths. Because Full collects these tests, the newly authorized safety conditions cannot be guaranteed. **Full was not started; Full backend/frontend counts remain unavailable.** No destructive database operation was performed under this authorization.

The safe focused selector `tests/test_windows_launcher.py tests/test_powershell_process.py -q` passed again: **42 passed in 44.11s**, zero failures/skips/setup errors. Previously successful standalone frontend verification (18 files, 208 tests), PowerShell 5.1 parsing (6 files), Python checks, and npm audit (0 vulnerabilities) remain valid on the unchanged implementation; they were not repeated. Read-only database checks verified parsed and live `second_brain` and `second_brain_test` identities on `127.0.0.1:5433`; both report revision `0018_extraction_reconciliation`. The development container remains `143fe60b72c5adc900bba304a88dffbe434e097c408feb3e2a7d9c5fcae0bc4a`, running with named volume `second-brain_postgres_data`. The launcher runtime still contains only the zero-length `launcher.lock`; no owned manifest or startup record remains. `git diff --check` exited 0.

Changed paths and Git status remain the same eleven CP127 paths listed in the prior gate section; all are unstaged. The final database ownership limitation remains unchanged: a potentially raced PostgreSQL start never grants launcher shutdown authority, and Stop/rollback leave that container running. **Current verdict: FAIL.** Next action is a separately scoped correction of the unsafe integration cleanup paths and same-connection identity guards, with tests proving unrelated rows survive, before invoking Full. This gate does not authorize broad cleanup, development database changes, container/volume recreation, provider calls, shortcuts, staging, committing, pushing, or CP128.

### Integration cleanup safety inventory (2026-12-09)

The requested blocking-test-infrastructure audit found a systemic incompatibility with the current CP127 authorization. AST inspection of `tests/integration/test_*.py` found **171 unscoped `session.execute(delete(Model))` sites in 45 files**, **7 bulk `session.query(Model).delete()` sites in 2 files**, **9 raw SQL DELETE candidates in 3 files**, and **14 prefix-predicate ORM deletion sites in 10 files**. The raw SQL candidates include some exact-ID deletes; they require individual classification. These counts identify static candidates, not a claim that every candidate is unsafe. In addition, exact-ID and `Session.delete(row)` paths must still be audited for a same-Session parsed/live identity guard before each destructive call. The existing migration helper `run_verified_alembic()` already verifies same-connection identity for its own migration action.

The 45 files with unscoped ORM deletion are: `test_agent_approval_api.py`, `test_agent_execution_api.py`, `test_agent_planning_api.py`, `test_agent_run_api.py`, `test_agent_runtime_persistence.py`, `test_answers.py`, `test_automation_agent_reservation.py`, `test_automation_api.py`, `test_automation_coordinator.py`, `test_automation_operator_api.py`, `test_automation_persistence.py`, `test_automation_scheduler.py`, `test_calendar_account_api.py`, `test_calendar_persistence.py`, `test_capture_api.py`, `test_connector_account_api.py`, `test_connector_persistence.py`, `test_connector_refresh_api.py`, `test_connector_refresh_schedules.py`, `test_curator_agent_api.py`, `test_daily_brief_events.py`, `test_embedding_endpoint.py`, `test_external_item_imports.py`, `test_linked_source_retrieval.py`, `test_memory_contradiction_detection.py`, `test_memory_embedding_batch.py`, `test_memory_endpoints.py`, `test_memory_expiration.py`, `test_memory_maintenance.py`, `test_memory_quality_refinement.py`, `test_memory_repository.py`, `test_memory_search_explained.py`, `test_memory_semantic_search.py`, `test_memory_similarity_detection.py`, `test_memory_supersession.py`, `test_project_endpoints.py`, `test_project_export.py`, `test_project_memory_models.py`, `test_project_repository.py`, `test_project_watch_changes.py`, `test_research_agent_api.py`, `test_source_api.py`, `test_v1_3_automation_acceptance.py`, `test_v1_4_connector_acceptance.py`, and `test_v1_5_calendar_acceptance.py`.

Additional bulk `query.delete()` sites are in `test_source_migration.py` and `test_curator_agent_api.py`. Raw SQL DELETE candidates occur in `test_memory_embeddings.py`, `test_memory_metadata_migration.py`, and `test_source_documents.py`. Prefix-based cleanup occurs in `test_automation_coordinator.py`, `test_daily_brief_events.py`, `test_file_ingestion_api.py`, `test_memory_proposal_promotion.py`, `test_memory_proposal_review.py`, `test_project_watch_changes.py`, `test_text_ingestion_api.py`, `test_v1_3_automation_acceptance.py`, `test_v1_4_connector_acceptance.py`, and `test_v1_5_calendar_acceptance.py`. Overlap between categories is intentional.

Concrete blocker: `test_memory_metadata_migration.py::test_metadata_migration_lifecycle_preserves_rows` deletes every `memory_sources` and `memories` row after a downgrade, with no known IDs for pre-existing rows. `test_source_documents.py::test_document_chunk_storage_constraints_ordering_and_cascades` likewise clears four complete tables after identity verification on a different connection. Exact test-owned cleanup cannot be inferred for pre-existing rows, and merely adding a database-name check would still erase unrelated sentinel data. Several other tests rely on an empty-table precondition. Making the suite safe requires fixture-by-fixture ownership tracking and assertions that tolerate preserved unrelated rows; a global delete guard or broad replacement predicate would not satisfy the contract. This is not safe to repair by a small infrastructure substitution within the present authorization. **No integration test or Full run was started, and no destructive operation occurred.** No focused behavioral cleanup regression can honestly be claimed until the cleanup implementation exists. Prior launcher-focused evidence remains unchanged.

**Current verdict: BLOCKED.** Only this report changed during this audit. The worktree still contains the prior eleven unstaged CP127 paths; no stage/commit/push occurred. Next action is an explicit scope decision for the integration-suite refactor or an isolated test-database strategy that demonstrably preserves unrelated records, followed by per-path same-connection guards, sentinel/failure behavioral tests, affected focused tests, and only then Full. Development database, container, named volume, providers, shortcuts, and CP128 remain untouched.

### Reassessment of the shared-schema migration blocker

The prior static inventory undercounted bulk `query.delete()` because its AST matcher required the receiver to be a direct call; `test_memory_metadata_migration.py:116-119` has four more unscoped bulk deletes, in addition to `test_source_migration.py:79-81`. Thus the confirmed bulk-query minimum is **7 sites in those two files**; `test_curator_agent_api.py` is an additional candidate requiring individual classification. The original 171 unscoped ORM sites in 45 files and the raw SQL/prefix candidate lists remain unchanged. These are candidate inventories; they do not certify that every destructive path has been made safe.

More decisively, `tests/integration/test_source_migration.py::test_upgrade_from_0002_downgrade_and_reupgrade` calls `run_verified_alembic(..., "downgrade", "0002_projects_memories")`. That helper correctly checks parsed and live `second_brain_test` identity on the migration connection, but `migrations/versions/0003_create_sources_and_memory_sources.py:68-77` then drops the entire `memory_sources` and `sources` tables. A pre-existing unrelated sentinel row in either table cannot survive this shared-schema downgrade. `0004_add_memory_metadata.py:87-112` also drops memory metadata columns on downgrade. The approved lifecycle test and the new requirement to preserve unrelated sentinel data therefore cannot both be demonstrated against this shared schema without a separately isolated transactional/schema test strategy. ID-scoped cleanup after the downgrade cannot restore the missing table rows or column values. No such isolation exists in the current test infrastructure, and the authorization forbids database recreation; altering migration semantics or deleting/recreating the database would exceed this checkpoint.

Per the explicit instruction to stop when a test cannot be made safe within the existing authorization, **no integration cleanup or migration test was run or edited**. No behavioral regression can honestly demonstrate sentinel preservation until isolation is designed and authorized. Only this report changed; Full remains unrun. The precise unresolved decision is whether the operator approves an isolation strategy for migration lifecycle tests that preserves pre-existing `second_brain_test` data, while the remaining per-file cleanup paths are converted to exact test-owned IDs and same-connection guards. Prior launcher, frontend, parser, quality, and audit evidence remains valid for the unchanged implementation.

### Migration lifecycle isolation assessment (2026-12-09)

**Transactional option:** PostgreSQL can roll back ordinary DDL, and `migrations/env.py` accepts an externally supplied SQLAlchemy connection. A safe outer-transaction proof would require one verified connection for every Alembic call, schema inspection, test insert, and assertion, with no intermediate commit and a final rollback; it would also need a failure-injection case and independent sentinel/revision checks after rollback. The current `run_verified_alembic()` opens a new connection and calls `connection.commit()` for each step. The lifecycle tests inspect and mutate through `get_engine()` and `Session` on other connections, which would not see uncommitted schema changes. Wrapping the existing test in an outer transaction therefore does **not** isolate the complete lifecycle. Rewriting all those steps to one connection would still issue DDL against shared application tables that may contain unrelated rows, which this request explicitly forbids. No shared-schema downgrade was attempted.

**Isolated-schema option:** a fresh, unpredictable run-owned schema inside the already verified `second_brain_test` database appears technically plausible. Each migration and application connection would need `search_path=<run-owned schema>,public`; Alembic's version table and unqualified application tables/FKs must be verified to remain in that schema. Read-only inspection confirms the current schema is `public`, default search path is `"$user", public`, and pgvector is installed in `public`; the isolated schema must resolve the vector type from `public` without owning or dropping the extension. The `0001` downgrade's `DROP EXTENSION IF EXISTS vector` is database-wide and must never run in the isolated-schema lifecycle. Cleanup would require verified run ownership and identity immediately before dropping only the exact run-owned schema, with interruption recovery and preservation tests. Schema creation/deletion is **not included** in the existing authorization, which covers approved test-database migration actions and exact test-owned record cleanup. This assessment did not create or drop a schema.

**Selected direction:** isolate lifecycle migrations in a per-run schema if the operator authorizes precisely `CREATE SCHEMA` and `DROP SCHEMA` for a nonce-named, verified run-owned schema within `second_brain_test`, plus any prerequisite test-owned objects there. Authorization must exclude `public`, pre-existing schemas, pgvector extension removal, other databases, and database/container/volume recreation. Before any implementation is accepted, focused behavioral tests must prove parsed/live same-connection database and schema identity, private Alembic versioning, FK and vector behavior, rollback or exact-schema cleanup after success/failure/interruption, and unchanged public-schema sentinel rows and migration revision. Existing launcher work and prior focused evidence remain unchanged. Only this report changed; `git diff --check` exited 0. **BLOCKED pending that narrow schema-operation authorization; Full remains deferred.**

### Authorized isolated lifecycle implementation (2026-12-09)

The operator authorized only nonce-named test-owned schema creation/deletion inside `second_brain_test`. A narrow helper in `tests/integration/migration_schema_isolation.py` now validates the parsed loopback/port/database URL and live database, creates a random owned schema and nonce marker inside one PostgreSQL transaction, records and rechecks the catalog OID/owner, effective search path, current schema, and marker before every migration action, and rolls the entire transaction back on success or failure. It never issues `DROP SCHEMA`; rollback removes the uncommitted schema. The helper stamps the private Alembic version table at `0001` so the global pgvector extension migration is never executed, rejects base/extension downgrades, and scans later migration scripts for shared-schema/extension/autocommit operations. `migrations/env.py` now honors an explicit `version_table_schema` only for the supplied test connection. `tests/integration/test_source_migration.py::test_upgrade_from_0002_downgrade_and_reupgrade` uses only that connection and explicitly inspects the owned schema.

The first focused lifecycle attempt failed because Alembic's default version-table resolution saw the public revision despite the private search path. Its outer transaction rolled back; a read-only check found public revision still `0018_extraction_reconciliation` and zero CP127 schemas. The explicit `version_table_schema` correction was made before rerunning. Final focused result: `tests/integration/test_migration_schema_isolation.py` (4 tests) plus the converted lifecycle selector (1 test), **5 passed in 4.28s**, zero failures/skips/setup errors. Focused Ruff lint passed and Ruff format check reported 4 files already formatted. `git diff --check` exited 0. Read-only final check: public revision `0018_extraction_reconciliation`, public memory count 1, and zero `cp127_mig_*` schemas. The behavioral tests compare public revision and row fingerprints before/after, exercise real upgrade/downgrade in the private schema, reject wrong URL, schema/search-path substitution, nonce mismatch and extension downgrade, inject an interruption and verify rollback, and prove consecutive runs use different schemas. No shared-schema downgrade, extension alteration, schema drop, development-data mutation, provider call, or shortcut installation occurred.

New/changed paths in this milestone: `migrations/env.py`, `tests/integration/migration_schema_isolation.py`, `tests/integration/test_migration_schema_isolation.py`, `tests/integration/test_source_migration.py`, and this report. Prior CP127 launcher paths remain unchanged and unstaged. **Full was not run:** only the source lifecycle selector has been isolated; other migration lifecycle selectors and the previously inventoried unscoped integration cleanup paths remain unsafe under the authorization. The new helper is not a blanket permission to run them. Full backend/frontend counts remain unavailable. Next action is to isolate or replace each remaining shared-schema lifecycle path and convert each broad cleanup to exact test-owned IDs with same-connection identity guards and preservation regressions, then rerun affected focused checks before Full. Current gate verdict: **FAIL pending those paths**.

Final helper hardening adds an independent read-only catalog check after connection disposal; if rollback leaves the exact run schema visible, it refuses and reports the schema identity without dropping anything. The final affected rerun after that change was **5 passed in 4.30s**; Ruff lint and format checks on all four affected Python files passed, and `git diff --check` exited 0. No Full run followed because unrelated integration cleanup remains unsafe.

The connection now checks exact schema ownership before each destructive SQL statement emitted by Alembic and rejects explicit `public`/`pg_catalog` references and extension operations. A behavioral regression attempted `CREATE TABLE public.cp127_forbidden` and proved refusal before execution; the table remains absent. The final affected selector result after this hardening is **5 passed in 7.75s**; focused Ruff lint passed. Final read-only checks again found public revision `0018_extraction_reconciliation`, public memory count 1, zero remaining CP127 schemas, and no forbidden public table. This does not clear the separate unsafe cleanup inventory or authorize Full. Final changed-path inventory and unstaged Git status are the prior launcher paths plus `migrations/env.py`, `tests/integration/test_source_migration.py`, `tests/integration/migration_schema_isolation.py`, `tests/integration/test_migration_schema_isolation.py`, and this report.

### Consolidated Full safety inventory and remediation (2026-12-09)

This section supersedes the earlier scattered cleanup/migration inventories. Static inspection found 171 unscoped ORM delete sites in 45 files, 7 unscoped bulk `query.delete()` sites in `test_source_migration.py` and `test_memory_metadata_migration.py`, 9 raw SQL DELETE candidates in 3 files, and 14 prefix-predicate delete candidates in 10 files. Candidate categories overlap; exact-ID raw deletes are not automatically unsafe. The still-blocking paths are the broad deletes and any targeted delete lacking same-connection identity proof. No broad cleanup was executed or converted to a different broad predicate.

| Classification | Exact paths and status |
| --- | --- |
| Isolated migration schema required; **resolved** | `test_source_migration.py::test_upgrade_from_0002_downgrade_and_reupgrade`; `test_memory_proposals.py::test_proposal_migration_lifecycle`; `test_memory_text_search.py::test_search_migration_lifecycle_preserves_rows`; `test_memory_metadata_migration.py::test_metadata_migration_lifecycle_preserves_rows`; `test_memory_embeddings.py::test_embedding_migration_lifecycle_preserves_existing_memory`; `test_source_documents.py::test_source_document_migration_lifecycle_preserves_prior_schema`; `test_memory_expiration_migration.py::test_expiration_migration_upgrade_clean_downgrade_and_reupgrade`; `test_migrations.py::{test_automation_migration_test_database_downgrade_upgrade_lifecycle,test_capture_migration_upgrades_exact_0016_to_0017,test_extraction_reconciliation_migration_preserves_runs_and_lifecycle}`; moved `test_connector_persistence.py::test_connector_migration_test_database_lifecycle` to `test_connector_migration_lifecycle.py` to avoid that module's destructive autouse fixture. All 11 selectors use the existing owned-schema helper and its exact connection, with rollback rather than shared-schema repair. |
| Exact test-owned IDs possible only after fixture/test refactor; **unresolved** | Unscoped ORM cleanup remains in `test_agent_approval_api.py`, `test_agent_execution_api.py`, `test_agent_planning_api.py`, `test_agent_run_api.py`, `test_agent_runtime_persistence.py`, `test_answers.py`, `test_automation_agent_reservation.py`, `test_automation_api.py`, `test_automation_coordinator.py`, `test_automation_operator_api.py`, `test_automation_persistence.py`, `test_automation_scheduler.py`, `test_calendar_account_api.py`, `test_calendar_persistence.py`, `test_capture_api.py`, `test_connector_account_api.py`, `test_connector_persistence.py`, `test_connector_refresh_api.py`, `test_connector_refresh_schedules.py`, `test_curator_agent_api.py`, `test_daily_brief_events.py`, `test_embedding_endpoint.py`, `test_external_item_imports.py`, `test_linked_source_retrieval.py`, `test_memory_contradiction_detection.py`, `test_memory_embedding_batch.py`, `test_memory_endpoints.py`, `test_memory_expiration.py`, `test_memory_maintenance.py`, `test_memory_quality_refinement.py`, `test_memory_repository.py`, `test_memory_search_explained.py`, `test_memory_semantic_search.py`, `test_memory_similarity_detection.py`, `test_memory_supersession.py`, `test_project_endpoints.py`, `test_project_export.py`, `test_project_memory_models.py`, `test_project_repository.py`, `test_project_watch_changes.py`, `test_research_agent_api.py`, `test_source_api.py`, `test_v1_3_automation_acceptance.py`, `test_v1_4_connector_acceptance.py`, and `test_v1_5_calendar_acceptance.py`. Each needs owned-ID recording and dependency-aware exact cleanup, with same-Session identity checks before destructive calls and assertions tolerant of unrelated rows. Existing pre-test full-table deletes have no ownership proof and cannot run under current authorization. |
| Exact-ID/predicate review required; **unresolved** | Bulk `query.delete()` sites in `test_source_migration.py` and `test_memory_metadata_migration.py` outside their now-isolated lifecycle selectors; raw SQL candidates in `test_memory_embeddings.py`, `test_memory_metadata_migration.py`, and `test_source_documents.py` outside their isolated selectors; prefix-based cleanup in `test_automation_coordinator.py`, `test_daily_brief_events.py`, `test_file_ingestion_api.py`, `test_memory_proposal_promotion.py`, `test_memory_proposal_review.py`, `test_project_watch_changes.py`, `test_text_ingestion_api.py`, `test_v1_3_automation_acceptance.py`, `test_v1_4_connector_acceptance.py`, and `test_v1_5_calendar_acceptance.py`. Prefix/name matching is not proof of test ownership; record exact generated IDs before deletion. |
| Shared fixture architecture; **partly resolved** | `tests/integration/conftest.py::migrated_test_database` formerly upgraded `public` at setup/teardown. It now verifies live `second_brain_test` and exact public head revision on one read-only connection, refusing mismatch. Existing per-module fixtures that clear entire tables, especially `test_connector_persistence.py::clean_connector_tables`, still depend on empty-table assumptions. Keeping those assumptions would require authority to delete unrelated rows, which this CP127 authorization explicitly withholds. The safe direction is to refactor fixtures/tests to unique owned IDs and scoped assertions, or seek a separate test-isolation architecture decision; do not run these fixtures until that choice is implemented and proven. |

Affected non-destructive checks ran first. Individual converted lifecycle selectors passed; the combined `tests/integration/test_migration_schema_isolation.py` plus all 11 exact lifecycle selectors passed **15 tests in 32.96s**, zero failures/skips/setup errors. The read-only shared-head fixture selectors `test_alembic_upgrade_reaches_head` and `test_alembic_version_table_exists` passed **2 tests in 0.39s**. Ruff lint and format checks passed on 14 affected Python files; `git diff --check` exited 0. Final read-only checks: public revision `0018_extraction_reconciliation`, public memory count 1, and zero `cp127_mig_*` schemas. No public downgrade, extension alteration, database/container/volume operation, provider call, shortcut installation, stage, commit, or push occurred.

Changed paths in this milestone: `tests/integration/conftest.py`, `test_connector_persistence.py`, `test_connector_migration_lifecycle.py`, `test_memory_embeddings.py`, `test_memory_expiration_migration.py`, `test_memory_metadata_migration.py`, `test_memory_proposals.py`, `test_memory_text_search.py`, `test_migrations.py`, `test_source_documents.py`, and this report; prior launcher and schema helper changes remain. **Current verdict: BLOCKED. Full was not run.** The precise unresolved decision is how the broad-fixture tests will obtain isolated, exact row ownership and preserve arbitrary pre-existing sentinels while maintaining their assertions. Existing authorization does not permit clearing those rows. Next action: refactor the listed fixtures/test data to track generated IDs and test sentinel/failure preservation, then rerun only affected selectors; invoke Full only when every listed cleanup path is safe.

### Final cleanup batch stop point (2026-12-09)

The operator requested one focused batch for the unresolved cleanup inventory and explicitly required a stop if any test cannot safely isolate or identify its records. The first inspected path, `tests/integration/test_agent_approval_api.py::clean_agent_rows`, still runs unscoped `delete(AgentEvent)` and `delete(AgentRun)` before and after each test. Its `_fixture()` commits a newly created `AgentRun` before registering even the accompanying Memory/Project IDs; it never registers the run ID or IDs of events created later through the application. A partial setup failure or interruption after that commit can leave records with no independently durable exact-ID ownership evidence. Deleting by table, by a common run relationship discovered afterward, or by a prefix would infer ownership and could remove a pre-existing sentinel. The current in-memory `CREATED_MEMORY_IDS`/`CREATED_PROJECT_IDS` sets do not solve the run/event gap and are lost on interruption.

The safe correction requires an exact, failure-safe ownership journal that registers every test-created run/event/step/approval ID before cleanup may execute, including IDs created inside application requests, plus dependency-order deletion guarded by parsed and live `second_brain_test` identity on the same active Session. That design must be proven against pre-existing sentinel rows and injected partial setup/cleanup failures before the fixture can run. Existing authorization permits exact test-owned cleanup but does not permit deleting unregistered rows. Per the explicit stop condition, **no broad cleanup fixture was executed or modified, no new integration cleanup test ran, and Full remains unsafe/unrun**. The consolidated inventory in the preceding section remains authoritative for all other unresolved paths. Only this report changed in this turn; prior 15 migration/isolation tests and two read-only shared-schema tests remain valid. Next action is to establish that durable exact-ID capture mechanism for the first fixture, then apply it only where ownership is proven across the remaining inventory; do not substitute a broad filter or run Full meanwhile.

### One-batch cleanup preflight and complete blocker set (2026-12-09)

The operator requested inspection of every inventoried unsafe integration cleanup fixture before edits, and a complete blocker report if the specified one-batch fix cannot be made safely. AST inspection covered every `tests/integration/test_*.py` module and mapped destructive calls to fixtures/test bodies, UUID allocation, commits, and API requests. **No fixture was executed or changed** because the following cross-cutting issues cannot be solved by replacing `delete(Model)` with an ID predicate alone:

1. **Unowned pre-test rows:** 171 unscoped ORM delete sites remain in the 45 exact files listed in the consolidated table above. They run in setup and/or teardown across 49 fixture functions (some fixtures already use exact IDs and are not themselves unsafe). No fixture can assert that a pre-existing row in the table belongs to its test. The 45-file list is the complete current unscoped-ORM candidate set.
2. **Other bulk paths:** 7 unscoped `query(...).delete()` sites remain in `test_memory_metadata_migration.py` and `test_source_migration.py` outside their isolated lifecycle selectors; 7 table-wide raw SQL deletes remain in `test_memory_embeddings.py` and `test_source_documents.py`; 14 prefix-predicate delete candidates remain in the 10 files listed in the consolidated table. These must be individually converted to recorded exact IDs and guarded on the executing connection. The earlier raw-SQL count of 9 sites in 3 files is superseded after lifecycle conversion.
3. **IDs allocated after the API request begins:** `test_project_endpoints.py` creates Projects through `POST /projects` without supplying IDs; `Project.id` uses an ORM `uuid.uuid4` default, and the endpoint commits before returning the ID. Other API-heavy fixture files in the 45-file set similarly create indirect child rows. A test-only allocator/journal would have to participate in application/ORM inserts, record every generated parent and child UUID durably before commit, and survive rollback/interruption. Merely collecting response IDs afterward does not close the failure window. `test_agent_approval_api.py` demonstrates the same problem for unregistered AgentRun/Event IDs.
4. **Empty-state test semantics:** `test_project_endpoints.py::test_get_projects_empty_and_applies_pagination` asserts `GET /projects` returns `[]`, and its neighboring test asserts total project count zero. These assertions are incompatible with preserving an arbitrary pre-existing Project sentinel in the shared public schema after removing broad setup deletion. Similar global-empty/count assumptions must be identified and rewritten with scoped baselines or moved to a separately isolated application test schema. This is a test-architecture decision, not an authority to clear unrelated rows.
5. **Partial setup and indirect creation:** Many fixture files commit during setup or use application requests/background work, but no common durable ownership record spans those operations. An in-memory set or post-commit lookup by table, name prefix, or parent relation cannot independently prove ownership after an interruption. Dependency-order cleanup and same-Session parsed/live identity guards must be implemented and regression-tested for each participating model before any affected fixture runs.

This is the **complete remaining blocker set by mechanism** for the consolidated file inventory, rather than another stop at one fixture. The current authorization permits exact owned-record cleanup and test-owned schema work, but it does not identify or authorize deletion of pre-existing records, nor does it select between scoped-baseline assertions and broader application-test schema isolation. Proceeding with a bulk mechanical rewrite would either leave failing empty-state tests or silently infer ownership. A concrete architectural choice and durable test-owned UUID capture protocol are required to meet all stated conditions without changing product behavior; the one-batch remediation has not been implemented. No new focused test or Full result is claimed. Prior 15 safe migration/isolation and two shared-head selectors remain valid. Only this report changed this turn; all code paths and existing launcher evidence remain intact. Full is **unsafe and unrun**. Next action: approve a specific isolation/semantic strategy for tests that require a genuinely empty collection, then implement durable pre-insert ID capture and exact cleanup for the entire consolidated inventory, prove sentinel/failure behavior, and only then run affected tests and Full.

### Whole-suite schema isolation architecture decision (2026-12-09)

The operator stopped per-fixture rewrites and requested a bounded whole-suite schema proof. Existing `owned_migration_schema` deliberately creates an **uncommitted** transaction-local schema; other application connections and subprocesses cannot see it. `app.db.session.get_engine()` and the integration fixture create/cache engines from `DATABASE_URL`; several runners create their own engines, and subprocesses inherit a plain test URL. No current mechanism binds all of those pools/processes to one committed run-owned schema or verifies its ownership on each connection. Static inspection found explicit `public` references in some read-only tests that would need classification before suite-wide enforcement.

Controlled read-only proofs added to `tests/integration/test_migration_schema_isolation.py` establish the decisive boundary: with `search_path=owned,public`, an unqualified `memories` name before private tables exist resolves to `public.memories`; the current PostgreSQL role reports `DELETE` privilege on that shared table. A new subprocess using the plain configured URL resolves `current_schema()` to `public`. Removing `public` from `search_path` prevents unqualified `vector` type resolution because pgvector is installed in `public`. These are actual database observations, not string assertions; no shared write was attempted. Concurrent owned migration contexts initially exposed Alembic's module-level context race (`DuplicateTable` while stamping one private version table). The helper now serializes Alembic command calls with a process-local lock; two concurrent contexts then use distinct nonce schemas and both roll back. This correction does not extend authority to shared objects.

Focused result after the race correction and final privilege assertion: `tests/integration/test_migration_schema_isolation.py` **8 passed in 3.50s**, zero failures/skips/setup errors. Ruff lint passed for the helper/test pair; `git diff --check` exited 0. Read-only final check: public revision `0018_extraction_reconciliation`, public memory count 1, and zero remaining `cp127_mig_*` schemas. The only new source changes in this turn are the concurrency lock in `tests/integration/migration_schema_isolation.py`, the controlled proofs in `tests/integration/test_migration_schema_isolation.py`, and this report. Launcher and converted lifecycle selectors remain otherwise unchanged. Full was not run.

**Decision: BLOCKED.** `search_path` plus the current role cannot prove that an unqualified or explicitly qualified write from every application engine, fixture, and subprocess is confined to an owned schema. A robust whole-suite design needs a database principal that cannot read/write shared application tables, can use the existing `public.vector` type, and can create/use only its exact run-owned schema; then every engine/subprocess must carry that principal and a verified schema binding, with independent interruption/concurrency cleanup proof. The current CP127 authorization covers only nonce-owned schema create/drop inside `second_brain_test`, not role creation, grants, revokes, or changes to existing public privileges. The smallest remaining decision is authorization to provision or use a dedicated least-privilege test role with those exact rights, or an equally strong database-enforced isolation boundary. Until that boundary exists, do not commit a whole-suite schema, run broad cleanup tests, or invoke Full.

### Least-privilege role provisioning preflight (2026-12-09)

The operator subsequently authorized a dedicated CP127 execution role, but only if existing users' privileges and ownership stay unchanged and the role's authority is confined to `second_brain_test` plus exact nonce-owned schemas. Read-only catalog checks were performed through the configured `second_brain_test` connection after verifying live `current_database()`. PostgreSQL role creation was **not** attempted.

| Principal/object | Verified current privilege | Isolation impact |
| --- | --- | --- |
| Current provisioning login `second_brain` | Cluster-wide `SUPERUSER`, `CREATEDB`, `CREATEROLE`, `BYPASSRLS`, `LOGIN`; owns both `second_brain` and `second_brain_test` and the `public.vector` extension. | It is a provisioning identity only; it cannot be the restricted execution identity. |
| `PUBLIC` on `second_brain` | `CONNECT`, `TEMPORARY` inherited by every new login role. | A new login role cannot be limited to the test database under current ACLs. PostgreSQL has no per-role DENY to override the inherited grant. |
| `PUBLIC` on `second_brain_test` | `CONNECT`, `TEMPORARY` inherited by every new login role. | Test database connectivity is available, but not exclusive to that database. |
| `PUBLIC` on schema `public` | `USAGE`; `CREATE` belongs to `pg_database_owner`. | A new role can resolve objects in an unrelated/shared schema; access must be limited by additional privilege boundary and exact search-path checks. |
| `PUBLIC` on type `public.vector` | `USAGE`. | A restricted role could use pgvector without changing extension ownership or granting extra type rights. |

To deny a new LOGIN role access to `second_brain`, the existing `PUBLIC CONNECT` (and potentially `TEMPORARY`) grant on that development database would have to change for **all** users, or a separate server access-control mechanism would be needed. Both are outside this authorization; changing `PUBLIC` would also violate the explicit prohibition on changing existing users' privileges. A `NOLOGIN` execution role reached through a superuser session would not bind independent application/subprocess connections to a least-privilege login and would retain a privileged session identity, so it is not accepted as a workaround. No role, grant, schema, extension, database, container, or volume was modified; no credentials were stored or printed. Existing focused evidence remains unchanged, and Full was not run.

**Current verdict: BLOCKED before provisioning.** The smallest decision is whether the operator will authorize an access-control change that prevents the dedicated login from connecting to `second_brain` without unexpectedly changing existing users' effective access, or explicitly accept inherited database-level `CONNECT`/`TEMPORARY`/`public USAGE` while requiring database-enforced denial of every shared-table operation. Until the operator selects and authorizes a concrete boundary, no restricted role can satisfy the literal current scope; do not run broad integration tests or Full. Only this report changed in this turn; the existing uncommitted CP127 worktree and launcher runtime remain as previously documented.

### Final test isolation decision proposal (read-only, 2026-12-09)

Read-only recheck: the existing `db` Compose service uses `pgvector/pgvector:0.8.5-pg16-bookworm`, loopback-published PostgreSQL and the persistent `postgres_data` volume. The live shared server's HBA rules include `local all all trust`, loopback `host all all ... trust`, then a general SCRAM rule. PostgreSQL takes the **first matching** HBA rule, so a role/database-specific rejection would have to precede those trust rules and cover every applicable connection family. The current `second_brain` login is a cluster-wide superuser and owns both databases. `PUBLIC` inherits `CONNECT` and `TEMPORARY` on both databases, schema `public` has `PUBLIC USAGE`, and `public.vector` has `PUBLIC USAGE`. These grants permit connection, temporary objects, schema name resolution and vector type use respectively; **they do not themselves grant SELECT/INSERT/UPDATE/DELETE/DROP on shared tables**. A separate table-privilege proof is required. No role or HBA configuration was changed.

| Option | Protection and compatibility | Changes, authorization and rollback | Existing Full entry point |
| --- | --- | --- | --- |
| Restricted login plus exact HBA rejection for `second_brain` | A correctly ordered `reject` rule can block that login from the development database without revoking existing users' ACLs. It does not prevent access to other databases, nor does it isolate tests from shared `second_brain_test.public` tables. All API/ORM pools, fixtures, Alembic and subprocesses would still need the restricted role, a nonce-owned schema and enforced binding. `public.vector` remains usable only if its type/function/schema privileges and migrations are proven compatible. | Requires explicit authority to edit/reload the existing server's HBA file, create a cluster-wide role, manage credentials, and provision/clean an owned schema. Rollback removes only the exact added HBA rules/role/schema after identity and ownership checks; it must not alter existing grants or users. Misordered HBA rules or a privileged fallback URL defeat the boundary. | The CLI spelling can stay; the current script **cannot** stay as written because it hardcodes privileged URLs and shared port. |
| Separate run-owned PostgreSQL test instance (**recommended**) | A distinct PostgreSQL process, data directory and loopback endpoint give all test tables, including `public`, an empty, run-owned namespace. Existing broad fixture cleanup and empty-collection assertions cannot reach the development instance if every test connection is bound and independently checked. Install/enable pgvector only inside the isolated instance, then prove vector DDL/functions, migrations and Alembic versioning there. Existing development users, ACLs, HBA, schemas, extension, data and named volume stay untouched. | Requires **new, specific authorization** to create and remove an exact nonce-owned test container and its isolated storage, plus test-only database/schema objects; the present CP127 role/schema authorization does not cover container creation. No shared volume mount or Docker Compose recreation. Interruption leaves ambiguous artifacts intact; cleanup verifies run nonce, container identity, storage identity and live database before deleting only those owned artifacts. | Preserve `./scripts/verify.ps1 -Mode Full` invocation by changing its internals to create/bind/verify the run-owned endpoint and pass its URL to every child process. Current hardcoded `127.0.0.1:5433` guards and shared `public.alembic_version` head assumption require focused updates. |

**Recommendation:** use a separate isolated test instance. It avoids changing shared-server authentication and makes existing broad cleanup safe by database-instance separation rather than by rewriting 171 ORM delete sites. Use a private per-run credential (never source/log/report it); no test connection may use the existing superuser or shared port. The existing development database verification remains read-only. A run manifest must bind nonce, exact container/storage identities, endpoint, parsed and live `current_database() = second_brain_test`, and expected role; every application engine, API client, fixture, Alembic invocation and subprocess must derive its connection from that manifest and fail closed on mismatch. For the isolated instance, unqualified SQL and explicit `public` references are allowed only because its `public` belongs exclusively to that run; prove no cross-instance connection or foreign data mount. Test concurrent runs with distinct endpoints, interruption recovery, wrong endpoint/role rejection, pgvector, migrations, empty collections, broad cleanup, and before/after sentinels on the existing development and shared test instances. Preserve artifacts when ownership is uncertain.

**Decision/authorization still required:** approve creating and removing an exact nonce-owned PostgreSQL test container and its isolated storage, and test-only database/schema/extension lifecycle within it, with no shared container/volume modification. Provisioning is not authorized by this analysis request. Until granted and the binding/preservation proofs pass, Full remains unsafe and unrun. No code, role, HBA, container, database or runtime state changed in this decision pass; only this report was updated.

### Authorized isolated PostgreSQL verification — implementation progress (2026-12-09)

The operator authorized one nonce-owned isolated test container and dedicated storage per verification run. `scripts/isolated_test_db.py` now records a unique intent before Docker resource creation, uses the approved pgvector image, private run credentials and a loopback-assigned port distinct from 5433, and verifies exact Docker container ID, volume name/mountpoint, labels, image, mount, port, live `second_brain_test` identity, role and postmaster start. Incomplete provisioning and ambiguous identity retain evidence. Cleanup removes only the verified container ID and its exact volume; failed cleanup retains the manifest. `verify.ps1 -Mode Full` now provisions this environment, exports its URL to child stages, migrates only the isolated database, and runs verified cleanup in `finally`. `verify-databases.ps1`, the integration fixture and migration helper reject URL/manifest mismatches. The CP121 backup/restore test now targets the verified isolated container ID instead of the shared Compose `db` service. The healthy diagnostics test inherits the isolated URL. Launcher files are unchanged.

Non-destructive ownership fixtures: `tests/test_isolated_test_db.py` **3 passed**. Controlled authorized test instance: provisioned and reached live `second_brain_test` under its unique role, then Alembic upgraded `0001` through `0018` including pgvector exclusively there. Affected selectors `tests/integration/test_migration_schema_isolation.py` and `test_capture_security.py::test_cap15_protected_postgresql_backup_restores_capture_exactly` **9 passed in 35.05s**, zero failures/skips/setup errors. PowerShell 5.1 parsing of `verify.ps1` and `verify-databases.ps1` passed. Ruff lint passed on affected Python files; formatting was corrected. The controlled instance remains running pending final focused proof and exact cleanup. Full has not run yet.

Next: finish wrong-target and preservation proof, clean the controlled instance by exact ownership, run focused quality checks, then invoke Full once. Do not claim PASS until exact Full counts and post-run resource preservation are recorded. Current changed paths for this isolation work: `scripts/isolated_test_db.py`, `scripts/verify.ps1`, `scripts/verify-databases.ps1`, `tests/integration/conftest.py`, `tests/integration/migration_schema_isolation.py`, `tests/integration/test_capture_security.py`, `tests/test_diagnostics_script.py`, `tests/test_isolated_test_db.py`, and this report.

Focused gate update: the wrong-target `verify-databases.ps1` invocation refused an injected shared-port URL before connecting to it; valid isolated identity passed. The empty-project selector passed inside the isolated instance. Diagnostics initially failed because its read-only identity classifier expected port 5433; `app/diagnostics/service.py` now accepts a test URL on an assigned port only after verifying the exact isolated manifest, and the affected healthy diagnostics selector passed. `test_project_endpoints.py::test_get_projects_empty_and_applies_pagination` plus `test_diagnostics_script.py::test_healthy_test_database_execution_and_optional_json`: **2 passed** after correction. The controlled container and volume were removed by the exact ownership verifier; `docker ps -a` and `docker volume ls` show no remaining CP127-labeled resources. Existing shared container ID/image/mount, development revision `0018`, shared test revision `0018` and one shared memory row were read-only checked. Ruff lint, Ruff format (545 files), mypy (218 app files), pip check and `git diff --check` passed. Full is next; no broad test has run yet.

### Existing Full failure evidence and diagnosis boundary (2026-12-09)

The authorized `scripts/verify.ps1 -Mode Full` run subsequently provisioned its own isolated test container, migrated it from `0001` to `0018`, and passed pip check, Ruff lint, Ruff format and mypy. Pytest collected **1,644** tests and ended **1,541 passed, 1 failed, 102 setup errors, 14 warnings** in 733.55s; no skip count was reported. The failed selector was `tests/integration/test_memory_metadata_migration.py::test_metadata_defaults_values_constraints_and_superseding`. The first setup error shown in the progress stream was `tests/integration/test_linked_source_retrieval.py::test_bidirectional_retrieval_fields_order_pagination_and_empty_parents`, whose autouse `clean_rows` fixture deletes entire `memory_sources`, `sources`, `memories`, and `projects` tables. Later setup-error clusters appear in fixtures that likewise perform broad parent-table cleanup (`test_memory_endpoints`, `test_memory_repository`, `test_project_endpoints`, `test_source_api`, and related modules). This pattern suggests a cleanup/dependency-state interaction across modules, but **the exact exception, constraint, and number of distinct root causes are unverified**. The failed metadata selector separately performs unscoped bulk deletion of those four tables before its assertions; its failure point is likewise unverified. The migration-state hypothesis is weaker because later migration and schema-isolation selectors passed, but it cannot be excluded without traceback evidence.

No saved pytest traceback/log was found in the repository or current temp files. `Invoke-IsolatedProcess.ps1` buffers both streams only in memory; the command interface truncated its 270,815-token result, and `verify.ps1` removed the exact pytest basetemp on exit. Therefore **do not claim a confirmed first exception or group the 102 errors by actual root cause** from the available evidence. The script's ownership-verified `finally` cleanup reported success; read-only inspection shows zero CP127-labeled containers/volumes and no isolated manifest. Full stopped before Alembic postchecks and frontend stages. This turn made no source change and ran no test/provisioning/cleanup. Smallest safe continuation: preserve a sanitized failing pytest traceback from a focused replay of `test_linked_source_retrieval.py::test_bidirectional_retrieval_fields_order_pagination_and_empty_parents` after the preceding relevant modules, and the exact failed metadata selector, on a newly verified isolated instance. Classify the actual SQL exception and constraint before changing a fixture; do not rerun Full until focused correction passes. Current verdict: **BLOCKED**.

### Focused Full failure reproduction (2026-12-09)

One newly nonce-owned isolated PostgreSQL/pgvector container and dedicated volume were provisioned, verified by exact manifest/container/volume/live database identity, and migrated to revision `0018`. The integration modules in collection order through `test_memory_metadata_migration.py` were replayed without source or fixture edits. Complete redacted pytest traceback: `C:\Users\user\AppData\Local\Temp\cp127-repro-evidence-1796846251226.log` (**1 failed, 383 passed, 54 setup errors, 8 warnings**, 365.20s). The metadata selector was then invoked separately on the same still-owned isolated instance; redacted traceback: `C:\Users\user\AppData\Local\Temp\cp127-metadata-evidence-1796846688741.log` (**1 failed**). Both evidence files were checked not to contain the run password. The instance and volume were subsequently removed through the exact ownership verifier; no CP127-labeled Docker resources remain. The development container ID and named volume identity remain unchanged.

**Confirmed first exception:** `psycopg.errors.ForeignKeyViolation`, wrapped by `sqlalchemy.exc.IntegrityError`, at `tests/integration/test_linked_source_retrieval.py::clean_rows` line 31, `session.execute(delete(Project))`. PostgreSQL names constraint `calendar_account_revisions_project_id_fkey`: a `calendar_account_revisions` row still references the project. All **54 reproduced setup errors** contain this same database exception and `DELETE FROM projects`; they are one confirmed root-cause group in the replay. The separately invoked metadata selector fails at `tests/integration/test_memory_metadata_migration.py:114`, `session.query(Project).delete()`, with the **same** constraint and retained row. The original Full's 102 errors cannot be individually reclassified without its missing tracebacks, but the replay matches its first setup failure, affected fixture family and sole failed selector.

**Causal fixture state:** `tests/integration/test_calendar_persistence.py::clean_calendar_tables` deletes calendar child tables only **before** each test and has no teardown. Its final `test_export_v1_excludes_calendar_and_secret_canary` commits a Project and a `CalendarAccountRevision` referencing it. The next broad Project cleanup encounters the FK. This is a test cleanup/dependency-order defect exposed by whole-suite execution; no evidence implicates isolated endpoint binding, migration state or application behavior. Smallest safe correction is failure-safe teardown in that calendar fixture: verify exact isolated run, parsed/live `second_brain_test` identity on the executing Session before each destructive step, then remove only run-owned calendar child rows in FK order. Do not infer authority from table membership on shared data; this fixture must run only under the verified isolated instance. Affected focused selectors: the five `test_calendar_persistence.py` tests, `test_linked_source_retrieval.py::test_bidirectional_retrieval_fields_order_pagination_and_empty_parents`, and `test_memory_metadata_migration.py::test_metadata_defaults_values_constraints_and_superseding`, followed by the same prefix replay. No code correction or Full rerun occurred in this diagnosis turn. **ROOT CAUSE CONFIRMED for the focused reproduction; Full remains BLOCKED pending correction and verification.**

### Calendar cleanup correction and focused evidence (2026-12-10)

Changed only `tests/integration/test_calendar_persistence.py` plus this report. Its autouse fixture now uses `yield/finally`; cleanup requires the exact verified CP127 isolated-run manifest and matching Engine URL, then checks live `current_database()`, `current_user`, and `pg_postmaster_start_time()` on the **executing Session before each delete**. Calendar children are removed in FK order. The two tests that create Projects allocate/register exact UUIDs **before** insertion; teardown deletes only those Project IDs after calendar children, commits, and asserts the registered Projects no longer exist. Unrelated Projects are excluded by the exact-ID predicate. Without an isolated manifest or on identity mismatch, cleanup refuses; partial setup rolls back its Session transaction. Ordinary test failure runs `finally`; hard process interruption relies on exact run-owned instance cleanup, not fixture teardown.

One new exact-owned isolated PostgreSQL/pgvector instance was provisioned and migrated to `0018`. The five calendar persistence tests, `test_linked_source_retrieval.py::test_bidirectional_retrieval_fields_order_pagination_and_empty_parents`, and `test_memory_metadata_migration.py::test_metadata_defaults_values_constraints_and_superseding` ran together: **7 passed, zero failures/skips/setup errors**, 22.98s; sanitized output: `C:\Users\user\AppData\Local\Temp\cp127-calendar-focused-1796937275258.log`. Ruff lint and format checks on the changed test file passed. The previously failing ordered integration prefix replay through metadata yielded **437 passed, zero setup errors, one failure**, 9 warnings, 405.98s; sanitized traceback: `C:\Users\user\AppData\Local\Temp\cp127-calendar-prefix-1796937319753.log`. The original 54 reproduced FK setup errors and metadata failure are absent. Read-only post-run query found **zero** calendar account revisions referencing Projects. Both logs were checked not to contain the run password. The instance/container and dedicated volume were removed by exact ownership; zero CP127-labeled resources remain, and the development container ID plus named volume are unchanged.

The sole prefix failure is **separate and earlier in collection order**: `tests/integration/test_capture_security.py::test_cap15_protected_postgresql_backup_restores_capture_exactly` line 767 expected zero other sessions in `pg_stat_activity` before backup but observed one. A read-only query after pytest exited observed zero other sessions. No backup restore was attempted after that refusal. This does not implicate the calendar change, which runs later. Its transient connection source is unconfirmed; preserve the exclusivity safety check and diagnose it with focused evidence before any Full rerun. **Current verdict: BLOCKED for the ordered prefix gate; calendar FK correction itself is verified.** No Full run, launcher edit, provider call, shortcut installation, stage, commit, push, PR or CP128 work occurred.

### Backup exclusivity diagnosis (2026-12-10)

The existing failed prefix log records only `second_brain_test|1` from `pg_stat_activity`; it contains **no PID, backend start, application name, state, or client origin**. The original isolated container was already removed after that run, so the extra backend cannot be identified retrospectively. `get_engine().dispose()` closes pooled connections but cannot close a Session's still-checked-out connection; the backup test correctly refuses to start `pg_dump` or `pg_restore` when any other test-database backend remains. `verify_isolated_run` opens a short-lived independent SQLAlchemy connection before each Docker command and disposes it; a timing overlap was considered but not observed.

The only source change this turn is a diagnostic improvement in `tests/integration/test_capture_security.py::assert_exclusive_cli_target`: its **zero-other-session requirement is unchanged**. One read-only SQL statement now returns sanitized `pid`, `application_name`, `state`, `backend_start`, `client_addr`, `client_port`, and `backend_type` in the assertion on failure, without query text or credentials. This gives an exact backend identity on a future occurrence. A controlled owned SQLAlchemy connection was observed as PID **2241**, blank application name, `idle in transaction`, `client backend`, Docker gateway origin `172.17.0.1:50176`; after that connection closed, the count returned to zero. This proves the diagnostic distinguishes a held test connection from an empty state, but **does not identify the original unknown backend**.

One exact-owned isolated test instance was provisioned and migrated to `0018` for minimal reproductions. `tests/integration/test_capture_security.py`: **12 passed** (`C:\Users\user\AppData\Local\Temp\cp127-backup-focused-1796938920324.log`). Three immediately preceding capture modules plus the backup selector: **92 passed** (`C:\Users\user\AppData\Local\Temp\cp127-backup-preceding-1796938957706.log`). The ordered integration prefix only through `test_capture_security.py`, shorter than the 437-test replay: **257 passed**, 7 warnings (`C:\Users\user\AppData\Local\Temp\cp127-backup-prefix-1796939112720.log`). Eighty verifier-to-`psql` read-only timing checks found **0** overlapping backends. All three logs were checked not to contain the run password. The instance/container and dedicated volume were removed by exact ownership; zero CP127-labeled resources remain, and the development container ID/named volume are unchanged. Ruff lint, Ruff format and `git diff --check` passed on the changed test file. No Full run or unrelated code change occurred.

**Current classification: INCONCLUSIVE for the original extra session.** It may have been a transient owned checked-out Session or a concurrent infrastructure connection; the original count-only evidence cannot distinguish these from an unrelated backend. Do not weaken exclusivity, allow an extra connection, or terminate by PID. On the next reproducible failure, use the recorded PID/start/origin/state to trace the owning fixture or harness process, then close only that independently identified connection and rerun the backup selector plus the shortest reproducing ordered subset. Full remains pending a zero-failure focused gate.

### Controlled final Full gate — preflight (2026-12-11)

HEAD remains `2aef8df6c7de0d277ebd1d276e69dfd7c684e50c` on `main`. The dirty worktree contains only previously documented CP127 launcher, migration/test-isolation, fixture, diagnostics and report paths; no stage/commit/push occurred. No CP127-labeled Docker container or volume existed before this gate. The existing development container remains `143fe60b72c5adc900bba304a88dffbe434e097c408feb3e2a7d9c5fcae0bc4a`, running with named volume `second-brain_postgres_data`. Read-only baseline: development `second_brain` revision `0018_extraction_reconciliation`, 4 Projects and 6 Memories; shared `second_brain_test` revision `0018_extraction_reconciliation`, 1 Memory. Launcher runtime contains only the zero-length lock.

The zero-other-sessions backup rule remains intact. `scripts/verify.ps1` now retains the **complete** pytest stdout/stderr in a unique OS-temp evidence file outside the pytest basetemp, replacing the isolated run password and PostgreSQL URL with redaction tokens before writing or reporting. This prevents another truncated console result from losing the traceback. PowerShell 5.1 parsing passed. Focused `tests/test_windows_launcher.py tests/test_powershell_process.py tests/test_isolated_test_db.py`: **45 passed in 49.18s**, zero failures/skips/setup errors. `git diff --check` exited 0. The next action is one authorized `scripts/verify.ps1 -Mode Full` run; exact counts and preservation will be appended after it finishes.

### Controlled final Full gate — PASS (2026-12-11)

`./scripts/verify.ps1 -Mode Full` exited **0** on its first run after the focused gate; no Full rerun was needed. It created one nonce-owned isolated PostgreSQL/pgvector test container with dedicated storage, independently verified Docker IDs/labels/mount/loopback endpoint and live `second_brain_test` identity, migrated that instance from `0001` to `0018`, and removed only its exact verified container and volume after success. The backup/restore test's **zero-other-sessions rule remained enforced** and passed. Complete sanitized pytest evidence: `C:\Users\user\AppData\Local\Temp\second-brain-full-pytest-2deedfae8a6241a3a9c6676d92798df8.log` (15,825 bytes; no raw PostgreSQL URL found). The pytest basetemp was removed by the verifier.

| Full stage | Exact result |
| --- | --- |
| Backend pytest | **1,644 passed**, 0 failed, 0 skipped, 0 setup errors; 11 non-fatal warnings; 953.83s. |
| Frontend Vitest | **18 files, 208 tests passed**, 0 failed/skipped/setup errors. |
| Python quality | `pip check`: no broken requirements; Ruff lint passed; Ruff format: 545 files already formatted; mypy: no issues in 218 source files. |
| Database/migrations | Isolated `alembic upgrade head` completed `0001`–`0018`; `alembic current` and `heads`: sole `0018_extraction_reconciliation (head)`; `alembic check`: no new upgrade operations. |
| Frontend quality | ESLint, TypeScript check, non-watch Vitest and Vite production build passed; Vite transformed 111 modules. |
| Other gates | PowerShell 5.1 parse passed before Full; `git diff --check` passed during Full; `npm audit --audit-level=high`: **0 vulnerabilities**. |

Post-run read-only preservation check: zero CP127-labeled containers and volumes remain; existing development container ID `143fe60b72c5adc900bba304a88dffbe434e097c408feb3e2a7d9c5fcae0bc4a` remains running on named volume `second-brain_postgres_data` at the same mountpoint. The development `second_brain` database remains at revision `0018_extraction_reconciliation` with **4 Projects and 6 Memories**, matching the preflight counts. The existing shared `second_brain_test` remains at revision `0018_extraction_reconciliation` with **1 Memory**, also matching preflight. Launcher runtime contains only the zero-length `launcher.lock`; no owned manifest/startup record or test instance remains. No development-data mutation, shared-container/volume change, live provider call, or Desktop shortcut installation occurred.

Final unstaged changed-path inventory (HEAD `2aef8df6c7de0d277ebd1d276e69dfd7c684e50c`, branch `main`; **22 modified, 11 untracked**): modified `.gitignore`, `README.md`, `app/diagnostics/service.py`, `migrations/env.py`, `scripts/README.md`, `scripts/frontend-dev.ps1`, `scripts/start-api.ps1`, `scripts/verify-databases.ps1`, `scripts/verify.ps1`, `tests/integration/conftest.py`, `tests/integration/test_calendar_persistence.py`, `tests/integration/test_capture_security.py`, `tests/integration/test_connector_persistence.py`, `tests/integration/test_memory_embeddings.py`, `tests/integration/test_memory_expiration_migration.py`, `tests/integration/test_memory_metadata_migration.py`, `tests/integration/test_memory_proposals.py`, `tests/integration/test_memory_text_search.py`, `tests/integration/test_migrations.py`, `tests/integration/test_source_documents.py`, `tests/integration/test_source_migration.py`, `tests/test_diagnostics_script.py`; untracked `docs/checkpoint-127-report.md`, `scripts/Launcher.Common.psm1`, `scripts/install-desktop-shortcuts.ps1`, `scripts/isolated_test_db.py`, `scripts/start-second-brain.ps1`, `scripts/stop-second-brain.ps1`, `tests/integration/migration_schema_isolation.py`, `tests/integration/test_connector_migration_lifecycle.py`, `tests/integration/test_migration_schema_isolation.py`, `tests/test_isolated_test_db.py`, `tests/test_windows_launcher.py`. No staging, commit, push, PR or CP128 work was performed.

Remaining limitation: the launcher deliberately never claims PostgreSQL shutdown authority from an ambiguous/raced start; Stop and rollback preserve that container. Real stopped-to-running development database ownership acceptance remains deferred, and installed Desktop/browser acceptance belongs to CP128. **Verdict: PASS — CP127 is ready for commit review.**
