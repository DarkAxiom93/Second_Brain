# Checkpoint 125 report - extraction reliability and authorized reconciliation

## Interrupted-session recovery (2026-12-05)

The resumed session inspected the repository before making implementation or
database changes. The branch is `main`; HEAD remains the approved baseline
`4b8c6177bfc64140441a59fa7a259d03655bbf62`; the index is empty. The recovered
worktree contains 34 tracked modified paths and three untracked CP125 paths
(`app/models/memory_extraction_operation.py`,
`migrations/versions/0018_extraction_reconciliation.py`, and this report). No
pytest, Alembic, or prior verification process remained active. The only process
matched by inspection was the inspection command itself. No interrupted command
is treated as successful.

PostgreSQL Compose service `second-brain-db-1` was healthy on the required
`127.0.0.1:5433` binding. Neither database URL was inherited by the shell; the
repository verification scripts provide fixed loopback URLs for
`second_brain` and `second_brain_test`. The prior report established only
non-destructive Ruff, mypy, and focused unit/API evidence. PostgreSQL selectors,
migration lifecycle verification, and authoritative Full verification remained
unfinished. The operator's continuing CP125-only authorization permits those
operations solely against verified `second_brain_test`; development migration or
downgrade remains prohibited.

Recovery database inspection verified the parsed and live identities separately:
`DATABASE_URL` was `second_brain`/`second_brain`, and `TEST_DATABASE_URL` was
`second_brain_test`/`second_brain_test`. The test database was already at
`0018_extraction_reconciliation`, with no other test-database sessions or open
transactions. This was treated as recovered state, not as proof that an earlier
command completed.

The resumed focused CP125 gate passed all 11 collected cases from the seven
selectors listed below. The complete migration lifecycle file then passed 8/8.
Its destructive upgrade/downgrade helpers parse and reject any identity other
than `second_brain_test`, query `current_database()` on the same connection
immediately before each Alembic action, pass that exact connection into Alembic,
and restore head in fixture cleanup. No development migration or downgrade ran.
All extraction providers were fakes; no live or paid provider request occurred.

## Scope and architecture

CP125 starts from `4b8c6177bfc64140441a59fa7a259d03655bbf62` and changes only
backend extraction reliability, its persistence/API contracts, focused tests,
and documentation. It adds migration `0018_extraction_reconciliation` with the
minimum durable state required: a positive execution-attempt fence on the
existing canonical run and an additive `memory_extraction_operations` table.
Each caller-known operation UUID is immutably bound to one run attempt, Source,
document, authoritative legacy/unassigned/Project scope, provider, model,
prompt version, and canonical input hash before provider latency begins.

Rejected alternatives were an unrestricted latest-run lookup, a global token
search, using only a run UUID that is unavailable before provider work, holding
a database lock across provider latency, time-expiring pending runs, automatic
retry, and any background recovery worker. Existing Source scope guards remain
the authority primitive; no cryptography or new global authority was added.

## API and safe errors

Generation accepts an optional caller-known `operation_id` and always emits the
effective identity in `X-Second-Brain-Operation-ID`. Requests that explicitly
supply the field receive additive `operation_id` and `attempt` response fields;
legacy requests that omit it retain the exact published 15-key response body.
Typed failures emit a content-free `X-Second-Brain-Error-Code`. The closed taxonomy distinguishes
provider not configured/not verified, timeout, unavailability, request failure,
missing structured output, schema rejection, canonical rejection, concurrent
in-progress work, database unavailability, and ambiguity. Historical
`invalid_provider_response` values are not rewritten. The configuration route
exposes provider/model/prompt, validated `(0, 300]` timeout bounds, local
configuration, and always-false provider verification without a live request.

Exact reconciliation is POST because its typed body carries optional expected
identity fields. It revalidates the Source and omitted-legacy versus explicit-
unassigned scope, compares the immutable operation binding and current attempt,
rolls back the read transaction, returns no proposals or evidence, and has no
provider dependency. Framework validation for only the two extraction POST
boundaries is reduced to a safe content-free error.

## Transactions, interruption, and compatibility

The canonical uniqueness constraint and row lock permit at most one provider
execution per identity. The pending run and operation binding commit before the
provider call; no database lock crosses provider latency. Finalization locks the
run, verifies the claimed attempt is still pending, replaces proposals and marks
completion in one transaction. A stale execution cannot finalize a newer
attempt. Provider terminal failures close the matching attempt. A database
finalization fault is reported as ambiguous and retains the authoritative
pending state; elapsed time, HTTP abandonment, and process interruption never
invent failure or cancellation and never trigger retry. Retry remains explicit
and only follows terminal failed evidence.

Successful generation remains additive-compatible. Existing evidence offsets,
chunk coverage, bounds, provenance, review, promotion, capture-bound scope, and
authorized legacy Source behavior are unchanged. CP126 owns frontend operation
UUID generation, extraction-specific waiting, local cancel UX, reconciliation
polling, reload/stale-response handling, and joined browser acceptance.

## Executable evidence and current results

CP138 traceability selectors introduced or extended by CP125 are:

- `tests/test_extraction.py::test_extraction_configuration_is_content_free_and_never_claims_verified`
- `tests/integration/test_memory_proposal_generation.py::test_generation_persists_pending_provenance_and_reuses_completed_run`
- `tests/integration/test_memory_proposal_generation.py::test_closed_provider_failure_taxonomy`
- `tests/integration/test_memory_proposal_generation.py::test_finalization_database_fault_retains_pending_for_exact_reconciliation`
- `tests/integration/test_memory_proposal_generation.py::test_provider_process_interruption_does_not_invent_terminal_failure`
- `tests/integration/test_capture_conversion.py::test_extraction_reconciliation_exact_identity_and_scope_substitution_matrix`
- `tests/integration/test_capture_conversion.py::test_reconciliation_before_run_uuid_is_read_only_and_does_not_duplicate_cost`

The substitution matrix covers run, document, Source, operation token,
provider/model/prompt/input, Project-to-Project, Project-to-Unassigned, and
omitted capture-bound scope. It asserts no protected projection, no additional
provider call, and zero run/operation/proposal count change. The barrier test
proves authorized reconciliation while the run UUID has not reached the caller,
one-provider-call concurrency, and later completion. Existing CP121 tests retain
Project-to-Unassigned, Unassigned-to-Project, omitted/incorrect capture-bound
scope and legacy behavior coverage.

Prior non-destructive verification passed Ruff check and format-check, mypy over
218 application files, and the 49-test focused unit/API set. The prior wider
unit attempt reached 955 passes but was not a valid green gate: 29 tests could
not create their Windows pytest temporary directory, and two route snapshots
then exposed and led to the now-corrected additive routes. The resumed session
superseded that incomplete evidence with the focused, migration, and Full
results below. No live or paid provider request occurred. The original live
extraction incident remains unresolved.

## Resumed Full gate and blocking conflict

The resumed authoritative command was exactly `scripts/verify.ps1 -Mode Full`.
It verified both configured/live loopback database identities, then passed `pip
check`, Ruff lint, Ruff format over 535 files, and mypy over 218 application
files. The complete backend suite collected and passed **1568/1568** tests with
zero failures, skips, or setup errors in 354.61 seconds.

The gate then reported:

- Alembic current: `0017_capture_items` (development database)
- Alembic heads: `0018_extraction_reconciliation (head)`
- Alembic check: failed, `Target database is not up to date.`

Full stopped at that failure before frontend verification, so no authoritative
frontend test count exists for this attempt; frontend ESLint, TypeScript,
Vitest, and Vite build were not run. Making the encoded Full gate green would
require applying migration 0018 to the development database. The current CP125
instruction expressly requires stopping rather than modifying development data
or migrations, so the development database was left unchanged and the gate was
not weakened or redirected. A final read-only check confirmed development at
0017, test at 0018, and zero other open transactions in both databases.

`git diff --check` exits zero; its only output is the existing Git warning that
LF worktree files would be converted to CRLF if Git rewrites them.

## Exact final worktree status

```text
 M app/api/routes/sources.py
 M app/diagnostics/service.py
 M app/extraction/openai_provider.py
 M app/extraction/provider.py
 M app/extraction/service.py
 M app/main.py
 M app/models/__init__.py
 M app/models/memory_extraction_run.py
 M app/project_export/models.py
 M app/schemas/memory_proposal.py
 M docs/API_CONVENTIONS.md
 M docs/ARCHITECTURE.md
 M docs/CHECKPOINTS.md
 M docs/KNOWN_LIMITATIONS.md
 M migrations/env.py
 M pyproject.toml
 M tests/integration/conftest.py
 M tests/integration/test_capture_conversion.py
 M tests/integration/test_connector_persistence.py
 M tests/integration/test_memory_embeddings.py
 M tests/integration/test_memory_expiration_migration.py
 M tests/integration/test_memory_metadata_migration.py
 M tests/integration/test_memory_proposal_generation.py
 M tests/integration/test_memory_proposals.py
 M tests/integration/test_memory_text_search.py
 M tests/integration/test_migrations.py
 M tests/integration/test_project_memory_migration.py
 M tests/integration/test_source_documents.py
 M tests/integration/test_source_migration.py
 M tests/test_extraction.py
 M tests/test_memory_routes.py
 M tests/test_models.py
 M tests/test_operations_routes.py
 M tests/test_project_routes.py
?? app/models/memory_extraction_operation.py
?? docs/checkpoint-125-report.md
?? migrations/versions/0018_extraction_reconciliation.py
```

## Prior verification verdict

**FAIL — CP125 remains blocked.** The implementation, focused CP125 evidence,
migration lifecycle evidence, and complete backend suite are green, but the
required unmodified Full gate cannot complete while the development database is
at 0017 and the code migration head is 0018. The frontend stage consequently
has no result. No code defect was confirmed during the resumed verification.

## Development migration readiness review (2026-12-05)

### Exact migration behavior

Revision `0018_extraction_reconciliation` has the sole parent
`0017_capture_items`. Its upgrade performs these operations, in order:

1. Adds integer column `memory_extraction_runs.attempt` with server default `1`
   and `NOT NULL`. PostgreSQL supplies `1` for every existing run, so this is an
   intentional backfill/modification of the logical row projection even though
   no explicit `UPDATE` is issued.
2. Adds check constraint `ck_memory_extraction_runs_attempt` requiring
   `attempt > 0`.
3. Creates empty table `memory_extraction_operations` with:
   - UUID primary key `id`;
   - non-null UUID foreign keys `run_id` (`memory_extraction_runs`, cascade on
     delete), `source_id` (`sources`, cascade), and `document_id`
     (`source_documents`, cascade);
   - positive non-null integer `attempt`;
   - non-null `scope_kind varchar(20)` and nullable UUID `project_id`
     (`projects`, restrict on delete);
   - non-null `provider varchar(50)`, `model varchar(100)`,
     `prompt_version varchar(50)`, and `input_hash char(64)`;
   - non-null timezone-aware `created_at`, server-defaulted to `now()`;
   - checks requiring a positive attempt, the closed scope catalog
     `legacy|unassigned|project`, a project UUID exactly for project scope, and
     a lowercase 64-hex input hash.
4. Creates non-unique index `ix_memory_extraction_operations_run_id` on
   `run_id`.

No existing table or column is removed or renamed on upgrade. No existing row
is deleted. No content, status, error code, identity, timestamp, or proposal is
rewritten. The sole existing-row effect is the `attempt = 1` default/backfill.
The new operation table begins empty; historical runs are not assigned invented
operation identities.

Downgrade is intentionally lossy for CP125 data: it drops the run-id index,
drops `memory_extraction_operations` and every operation row, drops the run
attempt check, and drops `memory_extraction_runs.attempt`. It does not delete
extraction runs or rewrite their pre-CP125 columns. It is a lifecycle-test tool,
not an approved development recovery procedure.

Alembic uses one supplied PostgreSQL connection and a transactional DDL
transaction. PostgreSQL can roll back the column, constraint, table, index, and
version-table change together if the revision fails. No application transaction
is held by the migration code itself outside Alembic. The DDL requires locks on
the affected catalog/table; application writers must therefore be quiesced to
avoid blocking and mixed-version writes.

Existing runs are compatible because every valid historical row receives
attempt `1`; the existing status constraint is unchanged and nullable
`error_code` is unchanged. The lifecycle fixture specifically preserved both a
pending run and a failed run whose historical error was
`invalid_provider_response`, through upgrade and downgrade. CP125 does not
rewrite that historical taxonomy. The SQL schema is additive for a running
V1.7 application, but the published V1.7 checkout does not know revision 0018;
its startup migration gate may reject an unknown newer revision. After upgrade,
use the CP125-capable application checkout. Do not treat V1.7 application
rollback against the upgraded database as supported recovery.

### Eight-test migration evidence

`tests/integration/test_migrations.py` passed 8/8 against the identity-verified
test database. The tests prove: upgrade reaches exact head 0018; the Alembic
version table exists; pgvector remains 0.8.5; the complete approved application
table inventory contains the new table and no unexpected table; the graph has
one head and 0018 directly follows 0017; the older automation lifecycle remains
reversible; exact 0016-to-0017 Capture migration remains valid; and the CP125
lifecycle preserves pending/failed runs and `invalid_provider_response`, assigns
attempt 1, creates the expected nullable/non-null columns, index and four foreign
keys, removes only CP125 structures on downgrade, and restores head in cleanup.
The helpers verify parsed `second_brain_test` identity and live
`current_database()` on the same connection immediately before every destructive
test action.

### Read-only development preflight

The parsed URL and live `current_database()` both identified exact loopback
database `second_brain` at `127.0.0.1:5433`. A read-only transaction reported:

- current revision `0017_capture_items`; expected path is the single direct
  upgrade `0017_capture_items -> 0018_extraction_reconciliation`;
- prerequisite tables `memory_extraction_runs`, `sources`, `source_documents`,
  and `projects` all exist; `memory_extraction_operations` does not;
- the existing run table has the expected V1.7 columns, input-hash/status
  checks, primary key, document/project foreign keys, and canonical identity
  unique constraint; it has no `attempt` column yet;
- neither `memory_extraction_operations` nor
  `ix_memory_extraction_operations_run_id` collides with an existing object;
- extraction-run counts by status: `failed=1`, `pending=0`, `completed=0`;
- historical `invalid_provider_response` count: `1`;
- no other database session, open transaction, ungranted lock, FastAPI process,
  or Vite process was present during inspection.

No current data conflict was found: all existing rows can accept attempt 1, and
the new table starts empty so its checks and foreign keys validate no historical
rows. This is a point-in-time preflight, not execution authority. Writers must
still be stopped and sessions/identity/revision rechecked immediately before a
future migration. The main operational risks are DDL lock contention,
interruption, insufficient disk space for the protected backup, and starting
mixed V1.7/CP125 application code. No unsafe schema assumption or migration
blocker was identified.

### Reviewable backup and upgrade procedure (not executed)

1. Record the exact commit/worktree and choose a protected, access-restricted
   backup directory with sufficient free space. Treat the dump and its hash and
   inventory as sensitive. Do not place them in the repository.
2. Stop the exact owned Vite process first and FastAPI/Uvicorn second. Do not
   stop or remove PostgreSQL. Verify ports 5173 and 8000 are closed, port 5433 is
   still the Compose PostgreSQL listener, and no application writer/session or
   open transaction remains. Do not terminate an unverified process.
3. Using the established runbook commands and exact database name, create the
   custom-format archive inside the existing container:

   ```powershell
   docker compose --env-file .env.example exec -T db `
     pg_dump -U second_brain -d second_brain -Fc -f /tmp/second-brain-cp125.dump
   docker compose --env-file .env.example exec -T db `
     pg_restore --list /tmp/second-brain-cp125.dump
   docker compose --env-file .env.example cp `
     db:/tmp/second-brain-cp125.dump C:\backup\second-brain-cp125.dump
   ```

4. Require successful `pg_restore --list` output with a plausible non-empty
   inventory, then record host archive size and SHA-256 without printing data:

   ```powershell
   Get-Item -LiteralPath C:\backup\second-brain-cp125.dump |
     Select-Object FullName,Length,LastWriteTimeUtc
   Get-FileHash -Algorithm SHA256 -LiteralPath `
     C:\backup\second-brain-cp125.dump
   ```

   Re-read size and SHA-256 before any future recovery use. Inventory validation
   plus a stable non-zero file and digest establishes archive readability and
   custody evidence; it is **not** a proven restore. A restore test requires
   separate authorization, an isolated database, exact target-identity checks,
   and post-restore verification. Never restore over `second_brain`.
5. After the host archive, size, digest, and inventory are safely recorded,
   remove only the exact container temporary file with the runbook's narrow
   `rm -f /tmp/second-brain-cp125.dump`. Preserve the database container and
   named volume; never use `down -v`.
6. Capture content-free pre-upgrade table counts, extraction status/error
   aggregates, current revision, and schema prerequisites. On one connection,
   verify the parsed URL is exact `second_brain`, query live
   `current_database() = 'second_brain'`, and require current revision exactly
   `0017_capture_items`. Abort on any mismatch, writer, lock, or changed state.
7. Under separate explicit human authorization, run only `alembic upgrade
   0018_extraction_reconciliation` from the CP125 worktree. Do not request a
   downgrade and do not recreate the database.
8. Before restarting writers, verify revision 0018, sole code head 0018, and
   `alembic check` success. Compare all captured application-table counts and
   extraction status/error aggregates; require the same run identities/counts,
   every historical run at attempt 1, the historical error unchanged, zero
   invented historical operation rows, expected constraints/FKs/index, and no
   unexpected schema diff.
9. Start the CP125-capable API and then Vite, require readiness, and run the
   remaining Full gate. Preserve the protected backup until human acceptance.
10. If migration fails, keep writers stopped, retain the complete error and
    backup evidence, verify whether PostgreSQL rolled the revision back, and
    escalate for forward repair. Do not run an in-place downgrade, delete rows,
    recreate the database, restore over development, remove the container, or
    delete the named volume. Any restore requires its own isolated-target plan
    and authorization.

### Independent frontend verification

`scripts/verify-frontend.ps1` completed successfully using existing installed
dependencies: ESLint passed; TypeScript project checking passed; Vitest passed
**188/188 tests in 17/17 files**; and the Vite production build transformed 109
modules and produced the production assets successfully. The established CI
dependency command `npm audit --audit-level=high` was run separately and found
**0 vulnerabilities**. No frontend file, lockfile, package, or installed
dependency was changed. This is independent frontend evidence only and does not
convert the previously failed Full invocation into a successful Full gate.

### Readiness verdict and remaining risks

**READY - development migration requires separate human authorization.** The
migration has a direct 0017-to-0018 path, no preflight conflict, transactional
rollback semantics, a tested historical-row backfill, and a concrete protected
backup/verification plan. Remaining risks are operational: writers must be
rechecked and quiesced, the backup must actually be created and validated, exact
identity/revision must be reverified immediately before DDL, sufficient storage
must be confirmed, and the published V1.7 checkout must not be restarted against
the newer revision. Full verification remains incomplete until an authorized
development upgrade makes Alembic current/check pass and the complete Full
command is rerun.

## Pre-migration compatibility and security gate (2026-12-05)

### Legacy frontend compatibility finding and correction

The unchanged `frontend/src/api/client.ts` client sends `project_id`,
`chunk_start`, `chunk_limit`, and `max_proposals_per_chunk`, but no
`operation_id`. Its `generateMemoryProposals` validator rejects any successful
body whose sorted keys differ from its exact 15-key catalog. The recovered CP125
route returned two additional keys (`operation_id`, `attempt`) for every request,
so the published frontend would have rejected an otherwise successful response.
This was a confirmed backend compatibility defect.

The narrow correction adds `LegacyMemoryProposalGenerationRead` containing the
exact pre-CP125 fields. `MemoryProposalGenerationRead` extends it with
`operation_id` and `attempt`. The route checks Pydantic's `model_fields_set`:
omitted-operation legacy requests return the legacy body, while requests that
explicitly send an operation UUID receive the extended operation-aware body.
Both paths still create the durable operation binding, and the effective UUID is
always exposed in `X-Second-Brain-Operation-ID`. No frontend file or behavior was
changed and no CP126 polling/cancellation UX was implemented.

Executable compatibility evidence reads the actual key literal from
`frontend/src/api/client.ts`, submits the actual legacy body, and requires exact
body-key equality. It also proves absence of `operation_id`/`attempt`, a valid
operation header, and the exact two-key extension when a UUID is explicitly
supplied.

### Direct reconciliation security and preservation evidence

`test_extraction_reconciliation_exact_identity_and_scope_substitution_matrix`
now directly exercises the new endpoint for authorized exact Project,
explicit-unassigned, and legacy Sources. Its negative table covers:

- Project-to-Project, Project-to-Unassigned, Unassigned-to-Project;
- omitted and incorrect capture-bound scope;
- substituted run, document, Source, and operation identities;
- mismatched provider, model, prompt version, and input hash.

Before denials, the test captures every persisted column for the exact relevant
`MemoryExtractionRun`, `MemoryExtractionOperation`, `MemoryProposal`, `Source`,
and `CaptureItem` rows. After **each** denial it requires a content-free response
containing only `detail` and byte/value-equivalent complete row snapshots. The
provider dependency resolver and provider invocation are counted independently:
the three authorized generation calls account for exactly three of each, and
all positive and negative reconciliation calls add zero resolutions and zero
invocations. Thus denial exposes no protected projection and mutates no relevant
application-domain field, rather than merely preserving aggregate counts.

`test_explicit_retry_fences_stale_operation_and_attempt` adds the previously
missing explicit-retry fence: attempt 1 fails terminally, a caller-explicit new
operation retries the same canonical run as attempt 2, the old operation returns
only an ambiguous 409 with no projection, the new operation reconciles the
completed second attempt, and persisted operation bindings remain `(run, 1)` and
`(run, 2)`.

### Changed-path necessity review

- `pyproject.toml` adds only the registered `cp125_security` pytest marker so
  strict marker validation accepts the new executable gate. No package or
  dependency version changes.
- `migrations/env.py` registers `MemoryExtractionOperation` so Alembic metadata
  and `alembic check` see the new table. Its supplied-connection branch is
  required so identity verification and destructive test migration execute on
  the same connection, closing the check/use gap.
- `app/project_export/models.py` advances only the expected current database
  revision to 0018. Export format name/version, supported source revisions,
  fields, serialization, and import/export contract remain unchanged; the new
  extraction-operation table is not added to Project export.
- `tests/integration/conftest.py` centralizes exact test-URL parsing, live
  `current_database()` verification, and Alembic execution on that same
  connection. Historical migration tests were mechanically routed through this
  safer helper because direct Alembic commands would otherwise open a different
  connection after a separate identity check. Their lifecycle targets and row,
  schema, constraint, failure, and preservation assertions were not removed or
  weakened. Head/table inventory assertions changed only from 0017 to 0018 and
  add the approved operation table.

No dependency upgrade, export-format change, unrelated production feature, or
weakened test assertion was introduced. Migration 0018 is unchanged by this
gate.

### Refined protected backup and migration plan (not executed)

1. Keep all application writers quiesced from before backup begins through
   migration and post-migration preservation verification. Stop only verified
   owned Vite then FastAPI/Uvicorn processes; leave PostgreSQL, its container,
   and named volume running. Recheck ports and `pg_stat_activity`; abort on an
   unidentified writer, transaction, lock, or listener.
2. Create a protected host directory outside the repository using a UTC
   timestamp plus random nonce. Use exclusive directory creation and fail if it
   already exists; never select or overwrite an existing archive. Restrict its
   ACL to the current operator before writing. Derive equally unique container
   source and host-copy verification paths, set container `umask 077`, and
   require `test ! -e` for both paths.
3. Run the established custom-format `pg_dump` against exact database
   `second_brain`. Check and record a zero exit code before continuing. Run
   `pg_restore --list` against that exact container source archive and require a
   non-empty plausible inventory and zero exit code. Compute its SHA-256 inside
   the container without printing archive data.
4. Copy to the unique protected host destination and require the copy command's
   zero exit code. Require non-zero host size and compute host SHA-256. Compare
   the exact lowercase source and host digests and abort on mismatch.
5. Verify the **actual host bytes** by copying that host archive back to the
   distinct exclusive protected container verification path, requiring zero
   exit status and matching SHA-256. Run both `pg_restore --list` and, where
   supported, `pg_restore --file=/dev/null` against that copied-back archive;
   require zero exits so all archive members are read/decompressed without a
   database restore. Remove only the two exact temporary container files after
   all evidence is safely recorded.
6. Record content-free preservation fingerprints before DDL: for each existing
   application table, stream rows in deterministic primary-key order, canonicalize
   every pre-0018 column with explicit type/null boundaries, and emit only table
   name, row count, and SHA-256. Separately record extraction status/error
   aggregates. Never print row values, IDs, content, provider output, or raw
   archive inventory containing personal names.
7. Immediately before migration, parse the configured URL and require loopback
   `second_brain`. Open one connection; on that same connection require
   `current_database() = 'second_brain'`, revision exactly
   `0017_capture_items`, no other writer/open transaction, and unchanged
   preflight fingerprints. Supply **that exact connection** through
   `alembic_config.attributes['connection']` and authorize only `upgrade
   0018_extraction_reconciliation`. This step remains prohibited until a new
   explicit human authorization.
8. Keep writers stopped. On the same connection/controlled session, require
   revision and sole head 0018, `alembic check` success, the expected new
   column/table/checks/FKs/index, attempt 1 for every historical run, zero
   invented historical operation rows, unchanged status/error aggregates, and
   exact matches for all pre-0018 table fingerprints computed over the same
   pre-existing columns.
9. Archive inventory, source/host digest agreement, full readability processing,
   non-zero size, and custody evidence validate an archive but do **not** prove a
   restore. A proven restore requires separate authorization, a new isolated
   identity-verified database, actual restore, and application/schema/data
   verification. Never restore over development.
10. On any non-zero exit, digest/fingerprint mismatch, DDL failure, or ambiguity,
    keep writers stopped and preserve evidence. Confirm transactional rollback
    state and escalate for forward repair. Do not downgrade development, delete
    rows, recreate a database, replace the volume, or perform destructive
    recovery.

### Focused pre-migration verification

The exact high-risk four-selector run passed **4/4**. The expanded affected gate
then passed **64/64** with zero failures, skips, or setup errors:

- `tests/integration/test_memory_proposal_generation.py::test_generation_persists_pending_provenance_and_reuses_completed_run`
- `tests/integration/test_memory_proposal_generation.py::test_explicit_retry_fences_stale_operation_and_attempt`
- `tests/integration/test_capture_conversion.py::test_extraction_reconciliation_exact_identity_and_scope_substitution_matrix`
- `tests/integration/test_capture_conversion.py::test_reconciliation_before_run_uuid_is_read_only_and_does_not_duplicate_cost`
- complete `tests/test_extraction.py`, `tests/test_memory_routes.py`, and
  `tests/integration/test_memory_proposal_generation.py` in the 64-test gate.

Ruff lint passed on all affected files, Ruff formatting was applied and then
passed, and mypy passed all 218 application files. Tests used only the verified
`second_brain_test` database and fake providers. No Full rerun, development
backup/migration/downgrade/restore, frontend change, or live provider call
occurred.

### Current pre-migration verdict

**READY - all pre-migration gates passed; awaiting explicit development
migration authorization.** The known Full blocker remains development revision
0017. Full must run only after separately authorized backup and upgrade make the
development database current.

## Authorized development migration execution (2026-12-05)

The operator explicitly authorized one protected development backup, one
forward-only `0017_capture_items` to `0018_extraction_reconciliation` migration,
post-migration preservation/readiness checks, and Full verification for CP125.
Development downgrade, restore, record deletion, database/container/volume
recreation, live provider use, and unrelated changes remained prohibited.

### Recovery and protected backup gate

Immediately before backup, the repository was `main` at baseline
`4b8c6177bfc64140441a59fa7a259d03655bbf62`, with an empty index and only the
intended CP125 paths. Migration 0018 retained reviewed SHA-256
`a31ff4db36ab39ea04dc8e209b7ccb497b2185df58b7684b1fbc7eb7f060ef75`;
the sole code head was 0018. No FastAPI/Vite writer, competing development
database session, open transaction, waiting lock, or unexpected listener was
present. Compose container
`143fe60b72c5adc900bba304a88dffbe434e097c408feb3e2a7d9c5fcae0bc4a`
was healthy on `127.0.0.1:5433`, named volume
`second-brain_postgres_data` existed, and drive C had 18,366,005,248 free bytes.

A repeatable-read, read-only transaction fingerprinted all 30 existing
application tables, every pre-0018 column, stable row order, counts, schema, and
extraction status/error aggregates without printing record values. It recorded
one failed historical extraction run with `invalid_provider_response`.

The invocation exclusively created ACL-protected directory
`C:\Users\user\SecondBrainBackups\cp125-20261205T163500Z-6b3f0e184a9d4c4d9e8a6c41f2712b75`
outside the repository and created custom-format archive
`second-brain-cp125.dump` without overwrite. All dump, inventory, digest, copy,
copied-back validation, full-readability, and exact temporary cleanup commands
exited zero. Evidence:

- size: **215,462 bytes**;
- host creation time: `2026-12-05T18:39:23Z`;
- source, host, and copied-back SHA-256:
  `e4091c9a3784b367ebe2d0eb295461c68a8322a235d3c1cb9ccc9611bf7d6de6`;
- inventory: 273 lines and every expected application table;
- actual copied host bytes passed both `pg_restore --list` and
  `pg_restore --file=/dev/null` without executing restored SQL;
- both invocation-owned container temporary archives were removed; the
  protected host archive remains.

This is archive inventory, custody, digest, and full-payload readability
validation. It is **not a proven restore test**; no restore was executed.

### Same-connection migration and preservation gate

With writers still quiesced, one SQLAlchemy connection verified parsed and live
database `second_brain`, exact starting revision `0017_capture_items`, zero
competing sessions, explicit target `0018_extraction_reconciliation`, a
five-second lock timeout, and a 60-second statement timeout. That exact
connection was passed through Alembic's `connection` attribute. The one reviewed
revision ran transactionally and committed at exact revision 0018; no
unrestricted `head`, retry, downgrade, or restore was used.

Before writer restart, a second repeatable-read gate recomputed all 30
pre-existing table fingerprints over exactly the pre-0018 columns. Every count
and SHA-256 matched. The one historical extraction run had `attempt=1`, remained
`failed`, and retained exact error `invalid_provider_response`; the new operation
table contained zero rows. The expected run attempt check, four operation-table
checks, four foreign keys with reviewed delete behavior, and run-id index were
present. No competing session existed. Alembic reported current 0018, sole head
0018, and `No new upgrade operations detected.` The same Compose container ID,
named volume, and protected backup SHA-256 remained unchanged.

### CP125-capable application readiness

Using the existing startup scripts, the CP125 checkout started Uvicorn only
after its exact development identity check and started Vite with existing
dependencies. Direct API and Vite-proxied `/health` returned `ok`; direct and
proxied `/ready` returned `ready`; the frontend root returned HTTP 200. The
extraction configuration route returned exactly the eight allowlisted keys,
`provider_verified=false`, and timeout 60 seconds. No extraction, embedding,
Answer, scheduler, connector, or provider operation ran. The exact owned Vite
and Uvicorn sessions then shut down cleanly; ports 5173 and 8000 closed and no
owned smoke process remained before verification.

The post-migration focused gate passed **64/64** with zero failures, skips, or
setup errors: complete `tests/test_extraction.py`, `tests/test_memory_routes.py`,
and `tests/integration/test_memory_proposal_generation.py`, plus the exact
reconciliation substitution/preservation and pre-run-UUID concurrency selectors.

### Final Full verification and independent closing checks

The unmodified `scripts/verify.ps1 -Mode Full` completed successfully:

- database identity verification: development `second_brain` and test
  `second_brain_test`, both at loopback `127.0.0.1:5433`;
- `pip check`: no broken requirements;
- Ruff lint: passed;
- Ruff format: 535 files formatted;
- mypy: 218 application files, no issues;
- backend pytest: **1569 passed**, zero failures/skips/setup errors, 285.98s;
- Alembic current: `0018_extraction_reconciliation (head)`;
- Alembic heads: `0018_extraction_reconciliation (head)`;
- Alembic check: `No new upgrade operations detected.`;
- frontend ESLint and TypeScript: passed;
- frontend Vitest: **188 passed in 17 files**;
- production Vite build: 109 modules transformed, successful;
- `git diff --check`: exit zero (only Git LF-to-CRLF notices).

The independent established `npm audit --audit-level=high` found **0
vulnerabilities**. After Full, both parsed/live database identities and revisions
were independently rechecked at exact 0018. All 30 development table
fingerprints still matched, the historical run remained attempt 1 with
`invalid_provider_response`, and the operation table remained empty. The
original container ID, named volume, protected 215,462-byte backup, ACL
protection, and SHA-256 remained unchanged. The index remained empty and all
intended changes remained unstaged and uncommitted.

One redundant closing Alembic read-only recheck initially inherited the
Docker-network host `db` because that separate shell omitted the explicit
Windows loopback URL. It failed during hostname resolution before connecting or
changing state. The command was not ignored: rerunning with explicit verified
`127.0.0.1:5433/second_brain` again reported current/head 0018 and no new
upgrade operations.

### V18-01 through V18-05 executable evidence

- **V18-01:**
  `test_extraction_reconciliation_exact_identity_and_scope_substitution_matrix`
  and
  `test_reconciliation_before_run_uuid_is_read_only_and_does_not_duplicate_cost`
  prove exact authorized reconciliation, all identity/scope substitutions,
  complete-row immutability, pending reconciliation before caller receives the
  run UUID, and one provider call.
- **V18-02:**
  `test_extraction_configuration_is_content_free_and_never_claims_verified`
  plus readiness smoke prove local configuration is distinct from the always-
  false provider verification projection and no credential is exposed.
- **V18-03:** `test_closed_provider_failure_taxonomy` and
  `test_finalization_database_fault_retains_pending_for_exact_reconciliation`
  prove closed safe codes and content-free hostile provider/database failures.
- **V18-04:**
  `test_provider_process_interruption_does_not_invent_terminal_failure` and the
  finalization-fault selector prove ambiguous local interruption does not invent
  cancellation/failure or authorize automatic retry.
- **V18-05:** `test_explicit_retry_fences_stale_operation_and_attempt`, the
  finalization-fault selector, and the pre-run-UUID concurrency selector prove
  attempt fencing, stale-operation denial, atomic finalization, and no duplicate
  provider/proposal work.

All selectors passed inside the 1569-test Full gate. The actual legacy frontend
contract evidence remains in
`test_generation_persists_pending_provenance_and_reuses_completed_run`: omitted
operation identity returns the exact 15-key body read from the unchanged client,
while explicit operation-aware requests receive only the approved two-field
extension and attempt fence.

### Final changed-path justification

The complete `git status --short` path list above remains current. Production
changes are limited to extraction provider error classification, durable
operation/attempt persistence and service logic, conditional legacy/operation-
aware schemas and Source routes, content-free request/configuration behavior,
model registration, diagnostics compatibility, and the unchanged version-1
export contract's expected database revision. Migration/env changes add only
reviewed revision 0018 and same-connection Alembic support. Test changes add
direct compatibility/security/fault/migration evidence and route historical
migration actions through the stronger exact test-database connection guard.
Documentation changes record the CP125 architecture, conventions, limitations,
checkpoint history, authorization, migration, backup, and verification evidence.
`pyproject.toml` adds only the CP125 pytest marker; no dependency changed.

### Remaining limitations and final verdict

Archive validation is **not** a proven restore; no restore was attempted. The
protected backup must remain protected until human acceptance. The original
live extraction incident and its upstream cause remain unresolved without a
separately authorized live-provider investigation; CP125 preserves its
historical `invalid_provider_response` evidence and makes future outcomes
diagnosable/reconcilable without claiming that incident was fixed upstream.
Frontend timeout/cancel/reload/polling UX remains correctly deferred to CP126.

**PASS - CP125 implementation, authorized development migration and Full
verification complete; ready for human review.**

## Final transaction-consistency remediation (2026-12-05)

A subsequent final security review found four insufficiently evidenced edge
conditions in the otherwise verified implementation. Reconciliation returned
ORM instances after rollback rather than an immutable result, terminal failure
persistence silently ignored commit/mismatch errors, timeout/connection errors
were treated as definite terminal failures, and the unique-identity race did
not bind the losing caller's operation UUID. The implementation now:

- executes exact reconciliation in one PostgreSQL `REPEATABLE READ, READ ONLY`
  transaction, joins the authorized operation and same-attempt run, copies only
  response scalars into a frozen result, and rolls back before returning it;
- reports an authorized inconsistent/stale operation/run binding as a safe
  `ambiguous_outcome` conflict without projecting mixed state;
- makes terminal failure persistence explicit and converts a failed, mismatched,
  or commit-ambiguous write into `ambiguous_outcome`; rollback cleanup also
  tolerates the post-commit acknowledgement-loss state;
- leaves timeout and connection failures pending, forcing exact reconciliation
  and preventing automatic or duplicate provider work;
- binds the losing concurrent first claimant's distinct operation UUID to the
  canonical pending run before returning `extraction_already_in_progress`; and
- maps actual OpenAI SDK timeout, connection, request, missing/refused output,
  and Pydantic schema failures to the closed taxonomy without network access.

New deterministic regression evidence covers a retry interleaved after the
reconciliation join has executed, an inconsistent persisted attempt binding,
failure-write rejection before commit, lost acknowledgement after a successful
failure commit, two simultaneous first claims with distinct operation UUIDs,
transport-pending duplicate denial, and the real adapter's mocked SDK boundary.
The first focused execution passed **20/20** (13 generation integration cases
plus seven adapter cases) with zero skips after exact test-database configuration.
The added ambiguous-commit selector then passed independently, as did the added
canonical adapter-boundary case. Final broader focused and Full results replace
these interim counts below after those gates complete.

The subsequent broader focused gate passed **48/48**, zero failures, skips, or
setup errors. Its exact selection was the complete
`test_memory_proposal_generation.py`, `test_openai_extraction_provider.py`,
`test_extraction.py`, and `test_migrations.py` modules plus
`test_extraction_reconciliation_exact_identity_and_scope_substitution_matrix`
and
`test_reconciliation_before_run_uuid_is_read_only_and_does_not_duplicate_cost`.

### Remediation closure matrix and final verification

| Required remediation | Implementation | Direct evidence |
| --- | --- | --- |
| Immutable, consistent reconciliation | One read-only repeatable-read transaction; authorized operation/run join; frozen scalar result copied before rollback; no post-rollback ORM access | `test_reconciliation_uses_one_immutable_transaction_snapshot`; `test_inconsistent_operation_run_attempt_binding_is_not_projected`; substitution matrix |
| Failure-write uncertainty | `_fail_run` returns persistence success; mismatch, database error, pre-commit failure, and post-commit acknowledgement loss all return `ambiguous_outcome` | `test_terminal_failure_persistence_fault_is_reported_as_ambiguous`; `test_terminal_failure_ambiguous_commit_requires_reconciliation` |
| Ambiguous transport | SDK timeout/connection responses remain pending; a new operation is bound but denied without a second provider call | timeout and unavailable cases in `test_closed_provider_failure_taxonomy` |
| Actual adapter taxonomy | Zero-network mocked OpenAI SDK timeout, connection, HTTP request, absent/refused structured output, Pydantic schema rejection, valid parse, and later canonical rejection | complete `tests/test_openai_extraction_provider.py` (8 tests) |
| Concurrent first claim | Unique-identity loser locks the canonical pending run and binds its distinct operation UUID before returning in-progress | `test_concurrent_first_claim_binds_both_operation_identities` |
| Legacy/security preservation | Exact legacy 15-key projection remains derived from the unchanged frontend key allowlist; operation-aware response adds only two approved fields; identity/scope substitution matrix and content-free errors remain enforced | legacy generation selector, substitution matrix, Full suite |

The final unmodified `.\scripts\verify.ps1 -Mode Full` completed successfully:

- verified parsed development `second_brain` and test `second_brain_test`
  loopback identities before tests;
- `pip check`: no broken requirements;
- Ruff lint: passed;
- Ruff format check: **536 files already formatted**;
- mypy: **218 application files**, no issues;
- backend pytest: **1582 passed**, zero failures, skips, or setup errors in
  490.17 seconds;
- Alembic current and sole head:
  `0018_extraction_reconciliation (head)`;
- Alembic check: `No new upgrade operations detected.`;
- frontend ESLint and TypeScript: passed;
- frontend Vitest: **188 passed in 17 files**;
- frontend production build: **109 modules transformed**, successful;
- final `git diff --check`: exit zero, with only informational LF-to-CRLF
  notices.

The final independent `npm audit --audit-level=high` completed successfully:
**0 vulnerabilities**. This remediation changed no frontend file, lockfile,
package, or dependency. The final read-only audit reconfirmed both
databases at revision 0018. Development retained exactly one historical run at
attempt 1, status `failed`, error `invalid_provider_response`; the development
operation table remained empty. No development application record was written
during remediation or Full, so the previously recorded exact matches for all 30
pre-0018 table count/SHA-256 fingerprints remain applicable. Container
`143fe60b72c5` remained healthy, named volume
`second-brain_postgres_data` remained mounted, and the protected 215,462-byte
backup retained SHA-256
`e4091c9a3784b367ebe2d0eb295461c68a8322a235d3c1cb9ccc9611bf7d6de6`.

Remaining limitations are unchanged: archive inventory and full-payload
readability are not a proven restore; no restore was run. The upstream cause of
the historical live provider failure remains outside CP125, and no live or paid
provider was called. Frontend reconciliation/reload UX remains deferred to
CP126.

### Final repository state

Branch `main` is at the approved baseline with divergence `0 0` from
`origin/main`. The index is empty. Complete `git status --short`:

```text
 M app/api/routes/sources.py
 M app/diagnostics/service.py
 M app/extraction/openai_provider.py
 M app/extraction/provider.py
 M app/extraction/service.py
 M app/main.py
 M app/models/__init__.py
 M app/models/memory_extraction_run.py
 M app/project_export/models.py
 M app/schemas/memory_proposal.py
 M docs/API_CONVENTIONS.md
 M docs/ARCHITECTURE.md
 M docs/CHECKPOINTS.md
 M docs/KNOWN_LIMITATIONS.md
 M migrations/env.py
 M pyproject.toml
 M tests/integration/conftest.py
 M tests/integration/test_capture_conversion.py
 M tests/integration/test_connector_persistence.py
 M tests/integration/test_memory_embeddings.py
 M tests/integration/test_memory_expiration_migration.py
 M tests/integration/test_memory_metadata_migration.py
 M tests/integration/test_memory_proposal_generation.py
 M tests/integration/test_memory_proposals.py
 M tests/integration/test_memory_text_search.py
 M tests/integration/test_migrations.py
 M tests/integration/test_project_memory_migration.py
 M tests/integration/test_source_documents.py
 M tests/integration/test_source_migration.py
 M tests/test_extraction.py
 M tests/test_memory_routes.py
 M tests/test_models.py
 M tests/test_operations_routes.py
 M tests/test_project_routes.py
?? app/models/memory_extraction_operation.py
?? docs/checkpoint-125-report.md
?? migrations/versions/0018_extraction_reconciliation.py
?? tests/test_openai_extraction_provider.py
```

The new adapter test path is required for the final mocked SDK security gate;
all other path justifications remain those recorded in “Final changed-path
justification.” No file is staged, committed, or pushed.

**PASS - CP125 implementation and verification complete, ready for human
review.**

## Final narrow identity and provider-outcome gate (2026-12-05)

Human review accepted the prior transaction-consistency remediation and found
two final narrow gaps. The immutable reconciliation join now additionally
requires operation/run equality for document, project with NULL-safe semantics,
provider, model, prompt version, input hash, and attempt, and joins the persisted
document to require its Source authority to equal the operation Source. It does
not recompute provider identity or rebind persisted history. The test-owned
identity regression independently corrupts document, Source/document relation,
project, provider, model, prompt version, input hash, and attempt; every case has
a successful valid-binding control, then returns a content-free 409 without a
projection, provider resolution/call, insertion, deletion, or count mutation.

The installed OpenAI SDK distinguishes status-bearing API failures from
connection/timeout and response-validation failures. The adapter now treats
HTTP 4xx status errors as definite request rejection, HTTP 5xx as ambiguous
provider availability, response/Pydantic validation as completed invalid
output, and arbitrary exceptions as `ProviderAmbiguousOutcomeError`. The
service preserves pending state for the new ambiguous class and for any other
unexpected provider exception, returns content-free `ambiguous_outcome`, and
continues to deny a subsequent generation request without another provider
call. Known request rejection and completed invalid/canonical output retain
their existing durably failed behavior.

The narrow provider/identity gate passed **34/34**. The broader focused gate
passed **60/60**, zero failures, skips, or setup errors. It comprised complete
generation, actual-adapter, extraction configuration, and migration modules plus
the exact scope/identity substitution matrix and pre-run-UUID concurrency
selector. No migration, frontend, dependency, development-data, or live-provider
change occurred. Final Full and closing preservation results follow below.

The final unmodified `.\scripts\verify.ps1 -Mode Full` passed completely:
database identity verification; `pip check`; Ruff lint; Ruff format check over
536 files; mypy over 218 application files; **1594/1594 backend tests** with
zero failures, skips, or setup errors in 314.58 seconds; Alembic current and
sole head `0018_extraction_reconciliation`; Alembic check with no new upgrade
operations; frontend ESLint and TypeScript; **188/188 Vitest tests in 17
files**; and the 109-module production build. `git diff --check` exited zero
with only informational line-ending notices. The independent
`npm audit --audit-level=high` reported **0 vulnerabilities**.

The closing read-only preservation audit verified development `second_brain`
and test `second_brain_test` at exact revision 0018. Development still contains
exactly one historical attempt-1 failed extraction with error
`invalid_provider_response` and zero operation rows. No development record was
modified; the previously matched 30-table pre-0018 fingerprints remain
applicable. PostgreSQL container `143fe60b72c5` remains healthy with named
volume `second-brain_postgres_data`. The protected backup remains 215,462 bytes
with SHA-256
`e4091c9a3784b367ebe2d0eb295461c68a8322a235d3c1cb9ccc9611bf7d6de6`.
HEAD remains approved baseline `4b8c6177bfc64140441a59fa7a259d03655bbf62`,
branch divergence is `0 0`, the index is empty, and the complete final status
is unchanged from the 38-path status block above. Existing compatibility,
concurrency, migration, and V18-01 through V18-05 evidence all remains green.

**PASS - CP125 final narrow identity and provider-outcome gate complete; ready
for human review.**

## Final pre-commit residual gate (2026-12-05)

The installed SDK exposes HTTP 408 through `APIStatusError`, but the status only
establishes that a request timeout was reported, not whether upstream work
started or terminated. The adapter now explicitly classifies status 408 with
connection, timeout, and 5xx outcomes as unresolved provider availability. The
service therefore preserves the pending run and its operation fence; exact
reconciliation returns pending and a subsequent generation request cannot call
the provider again. Other established non-408 4xx statuses retain definitive
request-rejection handling. A mocked SDK 408 case extends the real-adapter
matrix, and the existing provider-unavailable service case directly proves
pending reconciliation, content-free output, and duplicate-work denial.

The eight inconsistent-binding cases now take a complete exact persisted
snapshot after the intentional corruption and before reconciliation. The
snapshot contains every column of all exact-owned Sources, documents, projects,
the extraction run, operation, and proposals, plus global row counts for all six
protected tables. Each denial asserts the response contains only `detail`, an
explicit provider-dependency resolution counter remains zero, provider calls
remain unchanged, and the complete post-request snapshot equals the pre-request
snapshot. This detects field mutation and unexpected insertion or deletion, not
only count changes. Valid-binding positive controls remain present.

The narrow gate passed **35/35** and the broader CP125 focused gate passed
**61/61**, both with zero failures, skips, or setup errors. Ruff and mypy also
passed before the focused runs. Final Full and preservation results follow.

The final unmodified Full gate passed: `pip check`, Ruff, 536-file format
check, mypy over 218 application files, **1595/1595 backend tests** with zero
failures/skips/setup errors in 304.97 seconds, Alembic current/head/check at
0018 with no new operations, frontend ESLint and TypeScript, **188/188 Vitest
tests in 17 files**, the 109-module production build, and `git diff --check`.
The independent dependency audit reported **0 vulnerabilities**.

The closing read-only audit reconfirmed development `second_brain` and test
`second_brain_test` at revision 0018; the single historical development run
remains attempt 1, failed, `invalid_provider_response`, and the development
operation table remains empty. Container `143fe60b72c5` is healthy, volume
`second-brain_postgres_data` is preserved, and the protected 215,462-byte backup
still has SHA-256
`e4091c9a3784b367ebe2d0eb295461c68a8322a235d3c1cb9ccc9611bf7d6de6`.
HEAD is the approved baseline, divergence is `0 0`, the index is empty, and the
complete status remains the 38-path block recorded above.

**PASS - CP125 final pre-commit gate complete; ready for human review.**
