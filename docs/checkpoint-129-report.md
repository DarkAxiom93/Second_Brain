# CP129 — English/Hebrew localization foundation

Baseline: `3073ea5a9af44b99837b2792005ecf893ba2c8d0`.

## Boundary and implementation

- The repository and index were clean at entry and `HEAD` matched the approved baseline.
- CP129 adds presentation-only localization infrastructure. It does not translate every route, alter a backend contract, mutate stored user content, change retrieval, add a schema or migration, or call an AI provider.
- The closed catalog and preference type are exactly `en | he`; English is the deterministic default and i18next fallback. Reads remove an invalid stored value when possible and otherwise fail safely to English. Writes reject every value outside the closed catalog and catch unavailable/quota-failed storage. Only `second-brain:language` and the validated two-byte language code are written by this foundation.
- Startup reads the validated preference before React renders and applies the matching root `lang`/`dir`. Language changes update both root properties through one synchronization boundary and then notify the bundled i18next instance. English is LTR and Hebrew is RTL.
- Code-owned EN and HE catalogs are statically shaped from the English source type. Runtime tests additionally require identical flattened keys and identical interpolation-variable sets.
- React interpolation remains ordinary text rendering. No translation HTML parser, backend loader, `Trans` rich-text path, raw HTML API, or `dangerouslySetInnerHTML` was introduced. The hostile interpolation test proves the literal input bytes remain text and create no element.
- Reusable primitives now cover explicit-locale `Intl.DateTimeFormat`, `Intl.NumberFormat`, and `Intl.ListFormat`; mixed-direction `bdi dir="auto"`; and byte-preserving technical `bdi dir="ltr"`. CSS supplies bidi isolation/overflow containment and converts remaining physical list/accent declarations to logical inline properties.
- Settings contains the only CP129 language control. Its own labels and live change announcement use the new catalogs. Complete application translation and route-by-route RTL work remain CP130.

## Dependency decision

Adopted the roadmap-preferred libraries as exact runtime dependencies:

- `i18next@27.2.11`: supports Node 22 and TypeScript 5/6/7. The reviewed core advisory CVE-2026-63402 affects versions `<26.3.4`; the selected release is patched. Resources are static application imports, never attacker-supplied resource bundles.
- `react-i18next@18.0.3`: declares React `>=18`, i18next `>=27.0.1`, and TypeScript 5/6/7 compatibility, matching React 19.2.8, i18next 27.2.11, and TypeScript 6.0.3 in this repository.
- No optional filesystem, HTTP, language-detector, cache, or remote translation backend was added. This avoids the separate backend/middleware advisory surfaces and keeps language selection closed and local.
- `npm ls` resolved one deduplicated compatible i18next instance. Pre- and post-install `npm audit` reported zero vulnerabilities; the final low-threshold audit also reported zero.

Reviewed sources: npm package metadata for i18next/react-i18next and GitHub Advisory Database entry `GHSA-6jcc-5g8w-32mx` / `CVE-2026-63402` (reviewed 2026-11-23).

## Tested contracts

- Localization unit/component focus: **10 passed** — catalog completeness, interpolation parity, English fallback, hostile inert interpolation, exact preference validation, invalid cleanup, inaccessible/failed storage, UI switching and persistence, root direction, explicit-locale formatting, bidi isolation, and technical identifier byte preservation.
- Post-review localization plus application-shell focus: **2 files, 37 passed**, zero failures/skips.
- Final complete frontend Vitest suite: **19 files, 218 passed**, zero failures/skips.
- ESLint: passed after implementation and again after the final test.
- TypeScript project check: passed after implementation and again after the final test.
- Production Vite build: passed, 141 modules transformed. The existing non-fatal `>500 kB` chunk advisory remains; no code-splitting work is in CP129 scope.
- Dependency audit: `npm audit --audit-level=low` passed with **0 vulnerabilities**.
- Unsafe rendering omission scan found no production `dangerouslySetInnerHTML`, assignment to `innerHTML`, `insertAdjacentHTML`, `document.write`, or rich-text `Trans` usage.
- Physical CSS scan found no remaining `padding-left/right`, `margin-left/right`, `border-left/right`, or physical `left/right` declarations in `src/styles.css`.
- `git diff --check`: passed. No Full verification was run, as explicitly required for this review handoff.

## Changed paths

- `frontend/package.json`, `frontend/package-lock.json` — exact reviewed runtime dependencies.
- `frontend/src/i18n/catalogs/en.ts`, `he.ts` — typed complete foundation catalogs.
- `frontend/src/i18n/language.ts`, `index.ts` — closed validation, safe persistence, initialization, fallback, and root direction.
- `frontend/src/i18n/format.ts` — explicit-locale native Intl helpers.
- `frontend/src/i18n/BidiText.tsx` — mixed-direction and technical-identifier isolation primitives.
- `frontend/src/i18n/LanguagePreference.tsx` — localized accessible preference control.
- `frontend/src/i18n/i18n.test.tsx` — focused localization/security regressions.
- `frontend/src/main.tsx`, `frontend/src/Settings.tsx`, `frontend/src/styles.css` — initialization, minimal Settings integration, logical/bidi styles.
- `docs/checkpoint-129-report.md` — this review handoff.

## Deferred to CP130

CP130 must translate every route's visible copy, errors, statuses, empty/loading states, focus targets, accessible names, and live announcements; replace remaining ad hoc locale formatting with the foundation helpers where appropriate; complete intentional RTL layout/mirroring review; and apply the bidi/technical primitives consistently to all user content and machine/provenance values. CP130 must preserve the current route, domain, access-control, API, stored-content, and identifier-byte contracts.

## Authorized isolated Full verification — BLOCKED

The operator authorized one Full invocation with uniquely owned temporary PostgreSQL resources. Preflight confirmed `main` at exact baseline `3073ea5a9af44b99837b2792005ecf893ba2c8d0`, an empty index, and exactly the 14 paths listed above. Review initially found 16 paths: the untracked catalog barrel and standalone i18next augmentation were organizational-only. They were consolidated into the existing i18n entry point, bringing the inventory to the required 14 without changing behavior. The post-correction focused gate passed 37 tests plus ESLint, TypeScript, production build, low-threshold npm audit, dependency-tree compatibility, unsafe-rendering omission scan, and physical-CSS omission scan.

Read-only database/Docker preflight established:

- Existing container `143fe60b72c5adc900bba304a88dffbe434e097c408feb3e2a7d9c5fcae0bc4a` was the sole Docker container, healthy and unchanged on `second-brain_postgres_data`; inventory digest was `0b67aba0dea8ba30d7b300ce3d7f7a2e337eeb2ee629c4aed8893967d7e8b56e`.
- Six pre-existing volumes had inventory digest `6ce95976cb249a827859c6bda733369443028e33c746d58a29a53d4103050a19`.
- Live identity `second_brain|second_brain|160014`, revision `0018_extraction_reconciliation`, 32 public tables, and complete row-count digest `5a3fb00677399d60aa32a67a4ddc2444c961094f6bafb56f5444cf3fd6f579a8`.
- Live identity `second_brain_test|second_brain|160014`, revision `0018_extraction_reconciliation`, 32 public tables, and complete row-count digest `a73c36d5ec5576b85b4bf0f32b31d3f021c7352c0932d0de0a60b3fc2d377619`.
- No `cp127-isolated-*` container or volume existed before Full.

The single `./scripts/verify.ps1 -Mode Full` invocation used pytest base `second-brain-pytest-40f30d32cdc74791bfbd39464c5509fe`. Its exact isolated PostgreSQL instance was verified and migrated through `0018`; `pip check`, Ruff lint, Ruff format (**548 files**), and mypy (**218 source files**) passed. Complete pytest then failed: **1,643 passed, 6 failed, 0 skipped, 12 warnings in 913.95s**. Sanitized evidence is retained at `C:\Users\user\AppData\Local\Temp\second-brain-full-pytest-40f30d32cdc74791bfbd39464c5509fe.log`.

The first failure was the existing CP128 controlled launcher Stop refusing with `Process ancestry creation times are inconsistent.` That refusal left its controlled HTTP children listening on 8000/5173, which caused the other five failures as described in the diagnostic below. Exact failed selectors:

- `tests/test_launcher_acceptance.py::test_controlled_start_duplicate_stale_stop_and_restart`
- `tests/test_launcher_acceptance.py::test_controlled_partial_startup_rolls_back_only_owned_children`
- `tests/test_launcher_acceptance.py::test_controlled_healthy_unowned_responder_is_preserved`
- `tests/test_windows_launcher.py::test_orphaned_exact_descendant_is_stopped_and_unrelated_process_survives`
- `tests/test_windows_launcher.py::test_api_readiness_requires_exact_json_and_rejects_redirects`
- `tests/test_windows_launcher.py::test_frontend_identity_requires_exact_html_and_proxied_json`

Because backend pytest failed, Full stopped before Alembic current/heads/check, frontend verification, production build, dependency audit, and final diff stages. The successful focused frontend evidence remains **37 passed** for the affected files and **19 files / 218 passed** from the pre-Full complete frontend run; the Full frontend stage itself did not run. The verifier reported `isolated test PostgreSQL cleaned`, then also reported that exact pytest temporary-directory cleanup failed. The pytest base and sanitized log are retained as failure evidence.

Postflight finds zero `cp127-isolated-*` containers and zero such volumes. The sole existing container ID and both Docker inventory digests exactly match preflight. Both database identities, revisions, 32-table counts, and complete row-count digests exactly match preflight. Two controlled-test Python listeners remain on ports 8000 and 5173 under the retained pytest fixture evidence. They were not terminated: the launcher ownership gate refused, and CP129 does not authorize killing by PID/port or weakening the existing fail-closed rule.

**Verdict: BLOCKED — not commit-ready.** Full requires zero failures, skips, and setup errors, so the current evidence cannot support commit approval. No Full rerun occurred. The index remains empty; no stage, commit, push, PR, database mutation, provider call, or CP130 work occurred. Resolution belongs to a separately authorized launcher-test investigation or an operator-approved exact-evidence cleanup; CP129 localization code should not be broadened to remediate CP128 launcher behavior.

## Read-only launcher failure diagnosis

**Root cause confirmed.** The first selector is the sole initiating failure. `Get-DescendantProcessIds` snapshots `ProcessId`/`ParentProcessId` and traverses by PPID alone. On Windows, an orphan retains its historical PPID and that PID can be reused; the traversal can therefore admit an older unrelated process beneath a newer launcher node. `Get-VerifiedProcessTreeEvidence` subsequently detects the impossible creation order at line 456 and correctly fails closed with `Process ancestry creation times are inconsistent.` The rejected node was never journaled, so its exact PID is unavailable after the verifier's partial temp cleanup, but the exception can arise only from this admitted older-than-parent edge. The retained legitimate chains are creation-ordered. This is a pre-existing CP128 descendant-enumeration defect triggered by ambient PID-reuse state, not a CP129 regression: no launcher or test path differs from baseline, and the same CP128 suites previously passed 47 focused tests and a 1,649-test Full run.

The controlled acceptance test terminates only its unrelated sleep process in `finally`; it has no exact-owned fallback for API/frontend children after Stop refuses. That harness gap left both fixture servers alive. The two later acceptance tests then failed their initial `listener_open(8000/5173)` guard. The orphaned-descendant test uses port 8000 only as tree metadata; `Stop-JournaledProcessTree` line 473 observed the already-retained foreign listener and refused. Both readiness tests start a child that cannot bind the occupied port, but `http_fixture` mistakes the pre-existing listener for its own readiness; probes therefore hit the retained valid fixture server, making the invalid JSON/HTML cases fail with exits 48 and 50. Thus failures two through six are cascades, not independent launcher defects.

Read-only listener attribution:

- Port 8000: PID 24176, system Python 3.12, created `2026-12-11T14:05:55.7845774Z`; parent venv Python PID 14884 created `14:05:55.7449764Z`; parent PowerShell PID 15528 created `14:05:55.1773162Z`; recorded launcher parent PID 30740 has exited.
- Port 5173: PID 30052, system Python 3.12, created `2026-12-11T14:06:00.3136511Z`; parent venv Python PID 26012 created `14:06:00.2803935Z`; parent PowerShell PID 25416 created `14:05:59.7910760Z`; recorded launcher parent PID 30740 has exited.
- Both live chains execute the retained `test_controlled_start_duplicat0/controlled-http.py`; their PowerShell ancestors carry nonce `04d62b771ecd4b45ae92ea66d014ed33`, the exact fixture scripts, and repository fingerprint `7f8ddea3c4cb48a1415646544acca4bafcb9a73ea5d1fd762aa3d4f29d36bd25`, which independently matches SHA-256 of the canonical lowercase fixture repository path. This strongly attributes them to the failed Full fixture. However, pytest cleanup removed that fixture's runtime manifest/startup journal, the original launcher parent is gone, and the rejected ancestry node was never recorded. Under the launcher contract, current shutdown ownership is therefore **not independently complete**; no termination/adoption authority exists.

Smallest safe correction: in the CP128 descendant snapshot/traversal, resolve each candidate's executable and creation time before enqueueing it; ignore an older-than-parent PPID edge as impossible ancestry, while retaining fail-closed behavior for unavailable/changing identity. Add a deterministic mocked stale-PPID regression (proposed selector `tests/test_windows_launcher.py::test_descendant_enumeration_ignores_older_stale_parent_edge`) and add exact-identity, bounded test-only cleanup in `test_controlled_start_duplicate_stale_stop_and_restart` so an assertion cannot contaminate later fixed-port tests. Focused proof should run the new selector plus the six failed selectors in their original order. No localization change is indicated.

That diagnostic authorization ended without process changes. The operator subsequently authorized the focused correction below while keeping the retained listeners read-only.

## Focused launcher regression correction

The operator separately authorized the minimal CP128 correction during CP129. `Get-DescendantProcessIds` now requires the exact root creation identity, resolves each alleged child's current PID, parent PID, creation time and executable before enqueueing it, ignores only the cryptographically impossible older-than-parent PPID edge, and refuses missing, malformed, substituted, changed-parent, duplicate or cyclic identity. Both process-tree consumers pass the persisted exact root creation time. Existing nonce, repository, executable, script, port, probe, journal and revalidation gates remain unchanged; no ambiguous process gains termination authority.

The controlled launcher fixture now creates a unique 256-bit owner token and sentinel before any fixture process can start. Each newly created fixture server receives that exact capability and independently exits only when its sentinel disappears or changes. Test cleanup first verifies the sentinel's exact path content, then removes only that token; it does not discover or terminate by PID, port, name or PPID. New tests prove substituted tokens are refused and interrupted cleanup exits only the capability-bound child while an unrelated process survives.

Focused evidence after correcting test-only formatting/explicit PowerShell exit status:

- New regression set: **5 passed** — valid ancestry with a stale older PPID branch ignored, changed-parent/PID-reuse refusal, malformed identity refusal, cleanup-token substitution refusal, and interrupted exact-owned cleanup.
- Relevant safety set: **10 passed in 14.54s** — PowerShell 5.1 parsing; exact PID/creation/executable/nonce/script requirements; PID-substitution survival; current-launch exact-child cleanup; stale-parent/orphan refusal; all three new ancestry cases; and both cleanup-capability cases.
- Ruff lint and format checks passed for both changed test files.
- No Full rerun, database operation, provider call, or localization change occurred.

The six former failures were not rerun because the pre-existing retained CP129-Full listeners still occupy their fixed ports. Read-only reinspection found the same PIDs and creation times: 8000/PID 24176 (`2026-12-11T14:05:55.7845774Z`) and 5173/PID 30052 (`2026-12-11T14:06:00.3136511Z`). The strong fixture attribution described above remains, but complete launcher shutdown authority remains unavailable because pytest cleanup removed the manifest/startup journal, the launcher parent exited, and the rejected node was never journaled. The current correction and token capability cannot retroactively establish ownership over those older processes.

Focused-correction changed paths are `scripts/Launcher.Common.psm1`, `tests/test_windows_launcher.py`, `tests/test_launcher_acceptance.py`, and this report, additive to the existing 14 CP129 paths. Remaining blocker before Full: operator-approved handling of the retained listeners using an external/manual ownership decision, followed by the six selectors plus the relevant safety set on free ports. Full must remain unrun until that focused gate passes.

## Retained-listener read-only assessment

One read-only assessment at `2026-12-11T15:53:14.9286965Z` found exactly one loopback listener on each fixed port. Both listener PID and creation time exactly match the original Full failure evidence; neither identity has changed.

- Port 8000 remains PID 24176, system Python `C:\Users\user\AppData\Local\Programs\Python\Python312\python.exe`, created `2026-12-11T14:05:55.7845774Z`. Its live parents remain venv Python PID 14884, created `14:05:55.7449764Z`, and Windows PowerShell PID 15528, created `14:05:55.1773162Z`.
- Port 5173 remains PID 30052, the same system Python executable, created `2026-12-11T14:06:00.3136511Z`. Its live parents remain venv Python PID 26012, created `14:06:00.2803935Z`, and Windows PowerShell PID 25416, created `14:05:59.7910760Z`.
- Both Python command lines name the exact retained `second-brain-pytest-40f30d32cdc74791bfbd39464c5509fe/test_controlled_start_duplicat0/controlled-http.py` fixture and the expected API/8000 or frontend/5173 role. Each PowerShell ancestor names the corresponding exact fixture-repository script and contains nonce `04d62b771ecd4b45ae92ea66d014ed33` plus fingerprint `7f8ddea3c4cb48a1415646544acca4bafcb9a73ea5d1fd762aa3d4f29d36bd25`. Recomputing SHA-256 over the canonical lowercase fixture repository path produces that exact fingerprint.
- Both chains name original launcher parent PID 30740, which is no longer live. The fixture manifest and startup journal remain absent.

This proves unchanged, strong attribution to the original failed test fixture; it does **not** prove shutdown authority under the launcher contract. The required durable journal is absent, the launcher parent cannot be revalidated, and the rejected stale ancestry node was never recorded. No existing production or new token-based cleanup path may retroactively adopt these processes.

Non-destructive execution of the six blocked selectors is not feasible under current contracts on this host: the production probes, launcher scripts, controlled acceptance fixtures and readiness tests intentionally use fixed loopback ports 8000/5173. Port substitution would change the contract/tests, while a separate Windows VM or equivalent isolated host is not provided by the current harness and would constitute a separately provisioned environment.

Minimal operator action: explicitly authorize identity-bound manual cleanup of exactly the six currently live chain identities (24176/14884/15528 and 30052/26012/25416) only after immediate revalidation of each PID, creation time, executable, sanitized command, fixture path, parent link, nonce and fingerprint against this section. The cleanup must abort without touching anything if any field changes. After ports are confirmed free, run the six former failures and the 10-test safety set once; do not run Full until that focused gate passes.

## Authorized retained-process cleanup and focused gate

The operator granted a one-time exception for exactly PIDs 24176/14884/15528 and 30052/26012/25416. Preflight recomputed the fixture repository fingerprint, required the exact listener-to-PID mapping, and revalidated every PID, creation time, executable, parent PID, fixture/script path, role, nonce and fingerprint against the retained evidence. All six matched; original launcher PID 30740 remained absent. Sanitized identities were emitted before mutation.

The first cleanup command then failed closed before `.Kill()` because its numeric ordered-map lookup returned no expected identity; **zero processes were terminated**. A complete second six-identity preflight passed. Cleanup individually revalidated and terminated PowerShell PIDs 15528/25416 and venv Python PIDs 14884/26012. Before listener PID 24176's turn, it had already exited following its verified parent, so immediate revalidation failed and the loop stopped without another termination call. Read-only partial-state inspection then proved all six authorized identities absent and both ports had zero listeners; PID 30052 also exited naturally after its verified parent. No PID/port/wildcard/tree-wide kill occurred.

The first 16-selector focused run completed **13 passed, 3 failed in 93.33s**. Failure-safe token cleanup left both ports free. Sanitized failures were test-integration omissions introduced by the focused correction: `Test-ProcessEvidence -RequirePort` was the third ancestry caller not yet passing exact root creation time; both controlled-start selectors consequently failed post-readiness/rollback assertions. The unrelated-responder test still invoked the token-aware server with its old argument list and failed to listen. The minimum corrections pass persisted root creation to that caller and pass the pre-created sentinel/token to the unrelated responder; no ownership check was relaxed.

The exact focused gate was then run once on free ports: all six former failures plus the established 10-test safety set, **16 passed in 135.80s**, zero failures/skips/setup errors. Ruff lint and format checks passed immediately before that run. No Full run occurred.

Postflight preservation:

- All six authorized PIDs are absent; ports 8000 and 5173 each have zero listeners.
- Docker remains one existing container and six existing volumes with unchanged inventory digests `0b67aba0dea8ba30d7b300ce3d7f7a2e337eeb2ee629c4aed8893967d7e8b56e` and `6ce95976cb249a827859c6bda733369443028e33c746d58a29a53d4103050a19`.
- `second_brain` remains `0018_extraction_reconciliation`, 32 tables, row-count digest `5a3fb00677399d60aa32a67a4ddc2444c961094f6bafb56f5444cf3fd6f579a8`; `second_brain_test` remains the same revision/32 tables with digest `a73c36d5ec5576b85b4bf0f32b31d3f021c7352c0932d0de0a60b3fc2d377619`.
- Desktop Start/Stop shortcut SHA-256 values remain `B4428689B8032A1EE3AC7F90AF7DDD00E2D8083A0043E6C0A24C321C12BF08DE` and `F8B1DC03353FB7F5C4DA0822AF191D30846178DED79B04E5C091016A93774947`.

Final inventory is 17 paths: the original 14 CP129 paths plus `scripts/Launcher.Common.psm1`, `tests/test_launcher_acceptance.py`, and `tests/test_windows_launcher.py`. The index remains empty. The focused launcher blocker is resolved; CP129 is ready for a separately authorized single Full verification run, not yet commit-ready until that Full gate passes.

## Final isolated Full verification and commit-readiness

The separately authorized final Full workflow completed successfully under run ID `9cb41c6162a5477eb11ce7cd3d434b57`. Preflight confirmed `main` at approved baseline `3073ea5a9af44b99837b2792005ecf893ba2c8d0`, an empty index, exactly 17 CP129 changed paths, free ports 8000/5173, and unchanged pre-existing Docker, database, and Desktop-shortcut identities. The destructive-test connection was confined to the newly created, uniquely identified isolated PostgreSQL instance. The focused launcher gate immediately preceding Full passed **16/16**.

Accepted Full results:

- Backend pytest: **1,654 passed**, **0 failed**, **0 skipped**, **0 setup errors**; 14 warnings in 1,332.52 seconds. Sanitized log: `C:\Users\user\AppData\Local\Temp\second-brain-full-pytest-9cb41c6162a5477eb11ce7cd3d434b57.log`.
- Frontend Vitest: **19 files, 218 passed**, zero failures/skips, in 29.58 seconds.
- `pip check`, Ruff lint, Ruff format (**548 files**), and mypy (**218 source files**) passed.
- Alembic current/heads/check passed at sole head `0018_extraction_reconciliation` with no pending operations.
- Frontend ESLint, TypeScript project check, production Vite build (**140 modules**), and the established dependency/security audit passed. The non-fatal existing `>500 kB` chunk advisory remains deferred; it is not a verification failure or CP129 scope item.
- `git diff --check` passed. Full reported successful completion and isolated PostgreSQL cleanup.

Postflight found no isolated container, volume, manifest, or pytest database base remaining. The sole pre-existing container and six volumes retained inventory digests `0b67aba0dea8ba30d7b300ce3d7f7a2e337eeb2ee629c4aed8893967d7e8b56e` and `6ce95976cb249a827859c6bda733369443028e33c746d58a29a53d4103050a19`. Existing database identities remained `second_brain|second_brain|160014` and `second_brain_test|second_brain|160014`, both at revision `0018_extraction_reconciliation`; their row-count digests remained `5a3fb00677399d60aa32a67a4ddc2444c961094f6bafb56f5444cf3fd6f579a8` and `a73c36d5ec5576b85b4bf0f32b31d3f021c7352c0932d0de0a60b3fc2d377619`. Desktop Start/Stop shortcut hashes remained `B4428689B8032A1EE3AC7F90AF7DDD00E2D8083A0043E6C0A24C321C12BF08DE` and `F8B1DC03353FB7F5C4DA0822AF191D30846178DED79B04E5C091016A93774947`. Ports 8000/5173 were free and no test-created listener remained.

Final review confirms that the localization changes are limited to the approved typed EN/HE catalogs, validated preference/fallback, atomic root language/direction synchronization, Intl and bidi primitives, minimal Settings integration, logical CSS, inert translation rendering, and focused tests. The launcher changes are limited to the separately approved CP128 stale-PPID creation-time correction and exact-capability fixture cleanup regressions; strict fail-closed identity and ownership checks remain in force. No backend schema, data, retrieval, embedding, model, normalization, route, access-control, API, or stored-content contract changed. No secret, generated build artifact, cache, environment file, or unrelated feature is included.

The historical blocked sections above document superseded intermediate evidence and remediation; they are not the final checkpoint status. CP130 still owns application-wide copy migration, complete RTL/layout review, broader formatter adoption, and consistent bidi treatment across every route. Those items are intentionally not part of CP129 acceptance.

**Final verdict: PASS — CP129 is READY for an explicit local commit decision.** Nothing is staged or committed, and no push, PR, or CP130 work has begun.
