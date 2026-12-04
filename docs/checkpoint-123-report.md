# Checkpoint 123 report - Local V1.7 release hardening

Status: **Approved, complete, and published.** Local V1.7 is the current
published release.

## Baseline and CI history

Resumed CP123 began from clean synchronized `main` at exact commit
`d831f7b8a1c1873eca7a3ea51a29c2840920696e`; live remote `main` matched and
`origin/main...main` was `0 0`. Exact push CI run 97 (`46971789756`) was
`completed` / `success` for that SHA. Its non-database backend checks, locked
frontend installation, frontend checks, and audit all succeeded.

CP122's initial commit `8e8eae82302747346cd28eb718c33679fe943e11`
failed push CI run 95 (`40130826957`). Separate remediation commit
`b25f8faa531449c4d4ea80f10335f830e395d181` passed exact run 96
(`41237227148`). CP123-R1 commit
`d831f7b8a1c1873eca7a3ea51a29c2840920696e` resolved the dependency blocker
and passed run 97. CP122 and CP123-R1 were closed before CP123 final review.

CP123 was committed at
`64769f6c33be85542ddb5e4a761d246bd19ebf6e` and passed exact push CI run 98
(`47316960857`). CP116-CP123 and CP123-R1 are approved and complete. Annotated
tag object `efe82e9293be6da425bacadd79fba2181e2492ca` peels to that release
commit. GitHub Release `469082631`, **Second Brain Local V1.7**, was published
at `2026-12-04T11:41:16Z` at
<https://github.com/DarkAxiom93/Second_Brain/releases/tag/v1.7.0>. It is latest,
neither draft nor prerelease, and has zero uploaded assets.

## Final-review failures and remediation

The final read-only review failed CP123 because the pre-existing
`test_capture_security.py` autouse fixture deleted every CaptureItem before and
after each test. Its database identity check ran in a different connection from
the destructive transaction. Replacing that fixture with exact ownership then
exposed a second pre-existing ordering dependency: Capture persistence tests
left committed Projects, Captures, and Sources, while the Project import fixture
globally deleted AgentRun, MemoryEmbedding, Memory, and Project rows. The unsafe
Capture deletion had concealed both defects.

All three modules now allocate a unique per-invocation ownership ledger.
Idempotency hashes are registered before creation so interrupted responses are
recoverable; exact Project, Capture, Source, Memory, embedding, and AgentRun IDs
are recorded immediately after flush or successful creation. Cleanup validates
the parsed URL before connecting, executes `SELECT current_database()` in the
same Session and transaction as the deletes, and removes only recorded IDs in
foreign-key-safe order. Cleanup is transactional, retry-safe, idempotent, and
combines cleanup and test failures rather than hiding either. CAP12 now compares
the complete pre/post MemoryEmbedding rows instead of assuming a globally empty
table, preserving the original zero-mutation security contract in the presence
of unrelated records.

Nine executed regression cases were added: five for the security fixture and
four for persistence/import isolation. They cover committed Capture and
conversion interruptions, full-column unrelated sentinels, injected cleanup
rollback, exact retry, repeated cleanup, and wrong-database rejection before
connection. The original persistence-to-security-to-import order and the
reverse order both passed 38/38. A sentinel retained from an earlier failed
focused assertion was deliberately preserved because exact ownership had not
yet been registered; subsequent gates pass without deleting or modifying it.

The new cases are
`test_cp123_cleanup_removes_only_current_run_and_preserves_sentinel`, the two
parameters of `test_cp123_cleanup_recovers_committed_interrupted_setup`,
`test_cp123_cleanup_failure_rolls_back_then_retry_is_exact_and_idempotent`,
`test_cp123_cleanup_rejects_wrong_database_before_connecting`,
`test_persistence_cleanup_is_atomic_exact_retry_safe_and_idempotent`,
`test_persistence_cleanup_rejects_wrong_database_before_connecting`,
`test_import_cleanup_is_atomic_and_preserves_unrelated_graph`, and
`test_import_cleanup_rejects_wrong_database_before_connecting`.

The subsequent focused read-only review found three remaining blockers. The
security, persistence, and import sentinel tests registered finalizers only
after their sentinel commits; two expected-to-fail FK deletion transactions
lacked their own live identity query; and the retained-artifact inventory was
incomplete. All sentinel helpers now preregister exact UUIDs (or the exact
unique idempotency hash), use a separate ownership ledger, and have their
finalizer registered before the first persistent operation. Three additional
tests inject immediately after the real commit, then prove exact cleanup,
repeat cleanup, zero owned residue, and full-column preservation of an unrelated
graph. This protection applies to Python exception paths; it is not a claim
that finalizers run after forced process termination. Both FK restriction
DELETE attempts now validate the parsed URL before connecting and query
`current_database()` in the destructive Session immediately before DELETE.

The additional cases are
`test_cp123_sentinel_cleanup_recovers_immediate_post_commit_interruption`,
`test_persistence_sentinel_cleanup_recovers_immediate_post_commit_interruption`,
and `test_import_sentinel_cleanup_recovers_immediate_post_commit_interruption`.
The three affected modules passed 41/41 in both original and reverse order.

## Isolated clean installation and dependencies

A new detached disposable checkout at exact R1 SHA used neither the repository
`.venv` nor `node_modules`, the prior blocked checkout, nor its dependency
environment. Python 3.12 installed `.[dev]` with `--no-cache-dir`; `pip check`
and backend application import passed. Node 24.16.0 and npm 11.13.0 satisfy the
manifest requirements of Node `>=22.22.0` and npm `>=10.0.0`. A fresh locked
`npm ci` used a new isolated cache, installed 213 packages, and passed
dependency integrity, ESLint, TypeScript, all 188 frontend tests, and the
109-module production build. `npm audit --audit-level=high` and complete JSON
audit both reported zero vulnerabilities at every severity.

CP123-R1 accepted only direct `react-router` 8.3.0 to 8.5.1,
`eslint` 10.8.0 to 10.15.0, and `typescript-eslint` 8.65.0 to 8.73.0 changes.
Resolved security replacements are `cross-spawn` 7.1.2, `minimatch` 11.0.10,
`@eslint/config-array` 0.23.7, all `@typescript-eslint` internals at 8.73.0,
and `@remix-run/route-pattern` 0.22.1. React Router is the sole runtime change;
the lint families are development-only. The `nanoid` 5.1.16 override and
runtime prerequisites are unchanged. CP123-R1 changes no production
application source.

The following CP123-prefixed artifacts were confirmed present by directory name
only; restricted contents were not inspected:

- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-resumed-e22e35a1ce9a4e8d8a3036815f0b18b4`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-npm-6c6d02ea1d844f59a0a8daccfa7d3e3f`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-0ca78af36d2242ab9099e9f569a7baff`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-blocker-bd756a2f2baf43e98fb4fe24304353f0`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-cp121-68d5915d28204fc783b836f66b130a82`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-cp121-final-76fb7f0d86104c4c83cf23d441a74be1`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-final-cp121-ae41782ed5ea4edc87c92a129c67d1de`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-final-manifest-cp122-9dab657c18d94095b5f1555a68708f4a`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-final-original-order-6a2b5b7f31d74002ba47129d768a14aa`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-final-reverse-order-8d955e9cdd7b4a74bb813db03591b748`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-manifest-cp122-7a610df2a6614ee7aee573f6854a42b3`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-original-order-2-80bddb3caac9420e9f9a0be11b324981`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-original-order-d593133cb5a149f598ff014b98ab91d1`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-r1-f4df807f6ae94ea095ed86428be8c096`
- `C:\Users\user\AppData\Local\Temp\second-brain-cp123-reverse-order-5aa2c7993f6041be8e99156e8da0ef34`
- `C:\Users\user\AppData\Local\Temp\second-brain-pytest-cp123-8df03d29ba6342f4b387dd2bddd7458d`
- `C:\Users\user\AppData\Local\Temp\second-brain-pytest-cp123-gates-f72ccdd84c804db09ca4958a494df261-cap`
- `C:\Users\user\AppData\Local\Temp\second-brain-pytest-cp123-gates-f72ccdd84c804db09ca4958a494df261-joined`
- `C:\Users\user\AppData\Local\Temp\second-brain-pytest-cp123-gates-f72ccdd84c804db09ca4958a494df261-meta`

The earlier restricted checkout remains uninspected and unremoved. No removal
restriction was bypassed. The two earlier authoritative Full verifier base
directories, `second-brain-pytest-7154a36e9fef44c5ba2085b62e4d742d`
and `second-brain-pytest-2e1fe0ceea574be1aaf8a0b4bbf0d628`, were confirmed
absent after their exact owned cleanup. The two new focused bases
`second-brain-cp123-final-blockers-focused-3e877dc9efdd4da98990c4ad8dfed412`
and
`second-brain-cp123-final-blockers-focused-2-f0788b5f18074688a03b1d81e994450a`
were also confirmed absent; they are not retained artifacts. The final Full
base `second-brain-pytest-eda80b18146b46d9ba2d3fcef5e754ee` was likewise
confirmed absent after exact owned cleanup.

## Migration, CAP01-CAP18, and joined acceptance

Parsed and live database identities were exactly
`127.0.0.1:5433/second_brain` and `second_brain_test`. Alembic lineage is
linear with sole current/head `0017_capture_items`; all 7 migration lifecycle
tests passed and `alembic check` reported no new operations.

The authoritative ordered CAP01-CAP18 manifest retains 18 threat IDs and 44
unique executable selectors. Its validator/meta suite passed 12 tests. The
`cp121_security` selection executed 66 parameterized PostgreSQL instances,
with zero skips. Evidence covers exact Project/unassigned isolation, forged
identifiers, private idempotency material, transition/revision conflicts,
atomic and concurrent conversion, frozen provenance, hostile inert content,
privacy, indexed/keyset SQL ceilings, external-call tripwires, authority
omissions, export exclusion, protected recovery, destructive-loss controls,
and stable Source binding.

The complete CP122 file passed 11 tests: one joined real-route/service/database
journey plus six setup-interruption and four cleanup-delete fault cases. Exact
per-run markers, same-session live identity, primary-key-bounded cleanup,
rollback/retry/idempotence, and unrelated sentinel preservation remain intact.
The complete Capture frontend file passed 25 tests. Seven R1 Router cases passed
for BrowserRouter back/forward restoration and encoded/substituted parameters.

## Three-state backup, restart, and recovery

The existing CAP15 test now creates synthetic pending, discarded, and processed
CaptureItems in the same protected custom-format backup/restore. Before backup
and after recovery it compares exact `id`, scope, state, revision, content,
`created_at`, `updated_at`, `processed_at`, and `resulting_source_id`. It retains
the processed Source/document/chunk graph and asserts one Capture per exact ID,
one Source, one document, and one reverse provenance binding.

CAP15 performs one restore only. Owned-row deletion uses the three recorded
Capture IDs and recorded graph IDs after a same-session
`SELECT current_database()` proves `second_brain_test`. Immediately before
`pg_restore`, the custom archive inventory is revalidated for Capture, Source,
document, and chunk table data, and `psql` proves the actual CLI target is
`second_brain_test`. The test passed; both host and container temporary dumps
were removed. No development restore, database deletion, or volume deletion
occurred.

The joined CP122 case passed fresh-application restart recovery. Supported
database stop/start preserved exact fingerprint
`second_brain|0017_capture_items|2|0|0`, the same container identity, and named
volume `second-brain_postgres_data`.

## Stable release contracts

- Alembic sole head: `0017_capture_items`.
- Project export: `second-brain-project-export`, version 1. Supported source
  revisions are exactly 0009, 0010, 0011, 0014, 0015, and 0017; intermediate
  revision 0016 is not accepted.
- Capture rows and bindings remain excluded from Project export/import; full
  PostgreSQL backup includes them.
- Tool Registry: `agent-tools-v1`, exactly seven definitions, no Capture Tool.
- Google OAuth scopes remain `openid` and Calendar events read-only.
- Existing legacy/unbound Source behavior remains intact; capture-bound Source
  access derives only from immutable processed provenance and exact scope.
- No production application source, schema, migration, API, provider, Tool,
  Agent, Automation, Context Hub, OAuth, or export-format contract changed.

## Documentation and limitations

README, architecture, checkpoint history, roadmap, V1.7 roadmap, runbook, and
release notes describe Quick Capture, exact scope, triage,
conversion, reviewed-knowledge continuation, runtime prerequisites, migration,
backup/recovery, Project export limitations, CP122/CP123-R1 CI history, and
explicit exclusions. The historical pre-publication versions of these documents
correctly withheld publication metadata; post-publication synchronization now
records V1.7 as current and V1.6 as the preceding recovery release.

Browser history evidence uses BrowserRouter and jsdom History API. Encoded
parameter evidence uses real MemoryRouter matching and application validation.
Neither is installed-browser-engine evidence. Capture remains text-only and
local-only with no public purge, automatic classification, background work,
external write, remote/mobile/cloud boundary, or automatic knowledge promotion.

## Final verification

The fresh authoritative Full run passed dependency integrity, Ruff lint and
format, strict mypy, **1,557 backend tests**, Alembic current/head/check,
frontend ESLint and TypeScript, **188 frontend tests**, the 109-module
production build, and `git diff --check`, with zero failures, setup errors, and
skips. Full therefore passed **1,745 tests total**. The backend increase from
the 1,545-test baseline is 12 executed cleanup/isolation regression cases. The
last npm audit reported zero known
vulnerabilities.
Focused evidence includes 4/4 targeted interruption/guard cases, 41/41 in both

The unchanged CAP01-CAP18 manifest maps 44 unique selectors. Its original
security execution expanded to 58 PostgreSQL instances; the later final CP121
selection of 66 passed tests is distinct and must not be read as a manifest
selector count.

## Exact CP123 changed paths

- `README.md`
- `docs/ARCHITECTURE.md`
- `docs/CHECKPOINTS.md`
- `docs/LOCAL_V1_7_RELEASE_NOTES.md`
- `docs/LOCAL_V1_RUNBOOK.md`
- `docs/ROADMAP.md`
- `docs/V1_7_CAPTURE_TRIAGE_ROADMAP.md`
- `docs/checkpoint-123-report.md`
- `tests/integration/test_capture_security.py`
- `tests/integration/test_capture_persistence.py`
- `tests/integration/test_project_import.py`

These eleven CP123 paths were committed together at
`64769f6c33be85542ddb5e4a761d246bd19ebf6e`. No known release-hardening blocker
remained, and publication subsequently completed without changing production
authority.
