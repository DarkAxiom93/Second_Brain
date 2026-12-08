# Verification contract

## Database topology and identity

From Windows, PostgreSQL is `127.0.0.1:5433`; `db` is valid only within the
Compose network. `DATABASE_URL` must parse to `second_brain`, and
`TEST_DATABASE_URL` to `second_brain_test`. Both parsed URL identity and live
`SELECT current_database()` identity must match before database work. Never
downgrade the development database. Migration lifecycle tests may downgrade
only the verified `second_brain_test` database.

## Required checks

### Review-before-Full workflow

When an approved checkpoint explicitly calls for consolidated product-owner or
stakeholder review, implementation uses focused verification first. Run every
affected lint, type, test, build, and safe behavior check; document the results
and known limitations; then stop at the requested review boundary without
running Full. Once that review is approved, resolve its findings and run Full
before final checkpoint approval, release, merge, or any claim that the full
verification contract has passed.

This sequencing does not make focused checks authoritative and does not waive,
skip, narrow, or reorder any mandatory final, security, database-identity,
migration, integration, or release gate. A checkpoint that has only passed the
focused review stage remains pending final Full verification.

Full approval requires `pip check`, Ruff lint, Ruff format check, mypy, the
complete pytest suite, `alembic current`, `alembic heads`, `alembic check`, and
`git diff --check`. It also requires frontend ESLint, TypeScript checking,
non-watch Vitest, and a production Vite build through
`scripts/verify-frontend.ps1`. No integration test may be skipped.
`scripts/verify.ps1` encodes this contract. Frontend dependencies are installed
explicitly with `scripts/frontend-setup.ps1`; verification never installs them.

Quick verification is a focused development loop. Because the repository has no
reliable unit/integration marker, Quick runs tests outside `tests/integration`
and excludes the migration lifecycle file. It continues to collect root-level
tests, but deselects exactly
`tests/test_diagnostics_script.py::test_healthy_test_database_execution_and_optional_json`
because that one test explicitly requires the live verified PostgreSQL test
database. The containing file's other tests remain in Quick. Full performs no
such deselection and remains authoritative.
`-SkipDatabase` is documentation-only preflight and is insufficient for final
approval.

Every `verify.ps1` invocation gives all of its pytest stages one unique
`second-brain-pytest-<GUID>` base directory beneath the current Windows OS
temporary root. This avoids pytest's shared `pytest-of-<username>` root, which
may be inaccessible or belong to another process. Concurrent verification runs
therefore use different directories. Cleanup runs after success or failure and
may remove only the exact absolute, prefix-checked directory owned by that
invocation; existing pytest roots are neither inspected nor repaired. A pytest
failure remains authoritative if exact-path cleanup also fails, while a cleanup
failure after otherwise successful verification still fails the command.

On Windows, each external Full stage must run to completion in an isolated
process with redirected stdin, stdout, and stderr. Both output streams must be
drained concurrently before deterministic process disposal; the real exit code
must stop verification on failure. Do not replace this with native output
pipelines, inherited host standard handles, sleeps, retries, or suppressed
stderr. The helper and its focused checks remain Windows PowerShell 5.1
compatible. All three redirected handles remain valid until the child has
terminated and both output reads are complete; only then are stdin and the
process disposed.

Tests that launch nested Windows PowerShell processes use one shared test-only
file-backed capture helper. Child stdin is `DEVNULL`; stdout and stderr go to
separate uniquely owned files rather than nested `PIPE` handles. Those files
remain open until the child fully exits, are decoded separately with replacement
for invalid bytes, and are then removed by exact path. The helper performs one
attempt, preserves the real exit code, and never uses inherited pytest streams.

Live Uvicorn smoke testing is required when startup, routing, dependency wiring,
or public behavior changes; documentation/script-only changes need safe script
behavior checks instead. Provider calls must be faked unless explicitly
approved.

For the local UI smoke, start PostgreSQL, then FastAPI, then Vite as separate
processes. Browser requests to `http://127.0.0.1:5173/api/health` and
`/api/ready` must reach the backend through the Vite proxy. Stop Vite and
FastAPI before stopping PostgreSQL; preserve the database volume.

Start and stop PostgreSQL with the scripts. Shutdown uses `docker compose stop
db`, preserving the container and named volume; never use `down -v`.
