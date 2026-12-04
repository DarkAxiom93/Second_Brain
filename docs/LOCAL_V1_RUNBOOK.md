# Local V1.7 release-candidate runbook

This runbook is the supported Windows maintainer path for the unpublished Local
V1.7 release candidate. The current published release remains Local V1.6,
`v1.6.0`, from exact commit
`64c8215d142ba66f7788d2a71f3debf291cd9862`; it is the preceding application
recovery release for V1.7.
Run commands from the repository root in PowerShell. The backend is
local FastAPI, the frontend is local Vite, and PostgreSQL 16 with pgvector runs
in Docker Compose. Nothing here deploys to a network service.

## Prerequisites and dependency setup

- CPython 3.12
- Node.js 22.22 or newer and npm 10 or newer
- Docker Desktop using Linux containers, with Docker Compose v2
- Git and Windows PowerShell 5.1 or newer

Create the repository virtual environment and install the declared backend and
development dependencies. Do not place credentials in the repository.

```powershell
& 'C:\path\to\Python312\python.exe' -m venv .venv
& '.\.venv\Scripts\python.exe' -m pip install -e '.[dev]'
& '.\.venv\Scripts\python.exe' -m pip check
.\scripts\frontend-setup.ps1
```

`frontend-setup.ps1` runs locked `npm ci` in `frontend/` and never installs a
global package. Stop Vite before running it: Windows otherwise may hold the
Rolldown native binary open and `npm ci` will fail with `EPERM ... unlink`.

## Start the database and verify migrations

```powershell
.\scripts\dev-up.ps1
.\scripts\verify-databases.ps1
& '.\.venv\Scripts\python.exe' -m alembic current
& '.\.venv\Scripts\python.exe' -m alembic heads
& '.\.venv\Scripts\python.exe' -m alembic check
```

The parsed and live development identity must both be
`127.0.0.1:5433/second_brain`; the separate test database must be
`second_brain_test`. `alembic current` and the sole head must be
`0017_capture_items`, and `alembic check` must report no upgrade operations.
Never downgrade the development database.

## Start FastAPI and Vite

Open two additional PowerShell terminals and run:

```powershell
.\scripts\start-api.ps1
```

```powershell
.\scripts\frontend-dev.ps1
```

Open <http://127.0.0.1:5173>. Confirm the Vite proxy reaches both services:

```powershell
Invoke-RestMethod http://127.0.0.1:5173/api/health
Invoke-RestMethod http://127.0.0.1:5173/api/ready
```

The top-level screens are Dashboard, Projects, Sources, Proposals, Memories,
Search, Answers, Context Hub, Agent Runs, Automations, Notifications, and
Settings. Context Hub requires one exact Project or explicit unassigned scope
and groups audited local Sources, GitHub, and Google Calendar in a fixed order.
It reads existing PostgreSQL state only: it does not call providers, resolve
credentials, run models or embeddings, refresh/import content, write, schedule,
or grant Tool, Agent, or Automation authority. Provider-backed semantic/hybrid search,
proposal generation, and successful answered responses require configured
provider credentials; deterministic automated tests cover those success paths
when credentials are absent.

Use persistent `+ Capture` or application-local `Ctrl+Shift+C` for Quick
Capture. The visible default is explicit Unassigned; choose a Project only when
that exact scope is intended. `/inbox` browses one exact scope and state, runs
lexical search only after submission, and exposes revision-aware edit,
reassign, discard/restore, conversion, and scoped Source reopening. Capture
content is inert unreviewed text. Conversion creates one audited Source but no
Memory; reviewed knowledge still requires the existing proposal, approval, and
promotion actions.

Search uses the additive explained-search endpoint and displays deterministic
channel ranks and signals as ordering aids, never as confidence or certainty.
Lexical explained search requires no provider. Semantic and hybrid modes fail
safely when no provider is configured and never retry automatically.

Run one bounded scheduler tick only when due work should be processed:

```powershell
.\scripts\run-automation-scheduler.ps1
```

The scheduler is a dedicated operator process, not Uvicorn startup behavior.
Stopping it is safe: committed Automations, occurrences, Runs, and notifications
remain durable in PostgreSQL. Restart derives work only from committed state,
reclaims only expired generation-fenced leases, and reuses linked Runs. There is
no replay-all recovery. `create_only` is the default; `automatic_read_only` is
explicit opt-in. No database lock spans provider or Tool latency.

## Full verification

Keep PostgreSQL running, make sure the separate test database is reachable,
and run:

```powershell
.\scripts\verify.ps1 -Mode Full
```

Full verification checks database identities, `pip check`, Ruff lint and
format, mypy, the complete zero-skip pytest suite, Alembic current/heads/check,
frontend ESLint/TypeScript/Vitest/build, and `git diff --check`. Quick mode and
`-SkipDatabase` are not release approval.

## Diagnostics and maintenance

These commands are read-only and do not resolve providers:

```powershell
.\scripts\diagnose-system.ps1
.\scripts\diagnose-system.ps1 -ApiBaseUrl http://127.0.0.1:8000
.\scripts\audit-memory-maintenance.ps1 -DetailLimit 100
.\scripts\evaluate-retrieval.ps1 -BaselineCheck
```

Settings exposes the safe aggregate forms of diagnostics and maintenance. It
does not migrate, repair, embed, or otherwise mutate data.

## Project export and controlled import

Bundles contain private application data and are not encrypted. Store them
securely and never commit them.

```powershell
.\scripts\export-project.ps1 -ProjectId <uuid> -OutputPath C:\backup\project.sbexport
.\scripts\import-project.ps1 -BundlePath C:\backup\project.sbexport
```

Validation is read-only. Import execution is conflict-free only and requires
the exact manifest Project UUID:

```powershell
.\scripts\import-project.ps1 -BundlePath C:\backup\project.sbexport `
  -Execute -ExpectedProjectId <uuid>
```

Do not execute an import against a development database that already contains
any bundle identity. There is no merge, overwrite, remap, repair, or partial
import. See [PROJECT_EXPORT_FORMAT.md](PROJECT_EXPORT_FORMAT.md).

Format version 1 accepts source bundles produced at
`0009_memory_expiration`, `0010_agent_runtime_persistence`,
`0011_automation_persistence`, `0014_connector_refresh_schedules`,
`0015_calendar_persistence`, or `0017_capture_items`. Intermediate revision
`0016_calendar_event_observations` is not an accepted source revision. Current
export and import targets require
`0017_capture_items`. Project
bundles exclude Agent Runs, Steps, Tool invocations, Agent events, Approval
Requests, connector accounts/sync runs/items/import provenance/schedules/
occurrences, all Calendar account/revision/observation/runtime state, Hub
runtime/token state, credential references, provider payloads, hidden reasoning,
and other private runtime state. Imported ordinary Source/SourceDocument
records retain the existing version-1 semantics only. CaptureItems and their
Source bindings are excluded from Project bundles and cannot be moved through
Project export/import.

## Full database backup

Project bundles are not complete backups because Agent and Approval state is
excluded and CaptureItems are excluded. Full PostgreSQL backups include all
Capture states and their Source provenance. Use PostgreSQL custom format and
treat the result as highly sensitive. Create the destination directory first:

```powershell
docker compose --env-file .env.example exec -T db `
  pg_dump -U second_brain -d second_brain -Fc -f /tmp/second-brain.dump
docker compose --env-file .env.example cp db:/tmp/second-brain.dump C:\backup\second-brain.dump
docker compose --env-file .env.example exec -T db `
  pg_restore --list /tmp/second-brain.dump
docker compose --env-file .env.example exec -T db `
  rm -f /tmp/second-brain.dump
```

Verify the database name in every command. Do not restore over the development
database, recreate it, or delete its volume during routine verification. A
restore is destructive and requires separate approval, an isolated target
database, exact target-identity verification, and `pg_restore --list` before
execution.

## Safe shutdown

Stop Vite with `Ctrl+C`, then FastAPI with `Ctrl+C`, then stop PostgreSQL:

```powershell
.\scripts\dev-down.ps1
```

Confirm ports are closed and the named volume remains:

```powershell
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object LocalPort -in 5173,8000,5433
docker volume ls --format '{{.Name}}' | Select-String '^second-brain_postgres_data$'
```

`dev-down.ps1` uses `docker compose stop db`; it preserves the container and
volume. Never use `docker compose down -v`.

## Recovery

Local V1.7 persists CaptureItems at sole head `0017_capture_items`; normal
restart preserves pending, discarded, processed, and exact Source provenance.
There is no Capture partial restore or purge. Recovery uses a protected,
inventory-validated full PostgreSQL archive and an exact identity-checked
target under separate authorization.

Published Local V1.6 `v1.6.0` is the preceding application recovery release.
Use it only from a separate checkout with a backup verified compatible with
that release. Do not run V1.6 against the V1.7 development database, downgrade
`second_brain`, or restore over it. Prefer forward repair or an independently
verified restored target, and preserve the PostgreSQL container and
`second-brain_postgres_data` named volume. Version 1 Project import remains
validation-first and atomic, with no Capture data and no merge, overwrite,
remap, repair, or partial-import behavior.

## Troubleshooting

- Docker unavailable or unhealthy: start Docker Desktop with Linux containers,
  rerun `dev-up.ps1`, then inspect `docker compose --env-file .env.example ps`
  and `logs db`. Do not recreate the database or delete its volume.
- Port already in use: inspect the listener with
  `Get-NetTCPConnection -State Listen -LocalPort <port>` and its owning process.
  Stop only a process confirmed to belong to this repository.
- `npm ci` reports `EPERM` for a native `.node` file: stop Vite, confirm port
  5173 is closed, then rerun `frontend-setup.ps1`.
- Pytest temporary-directory access failures: use `verify.ps1`; it creates one
  GUID-named `second-brain-pytest-*` directory and cleans only that exact path.
  Do not delete shared `pytest-of-*` roots.
- A PowerShell child appears quiet: the verifier redirects and drains child
  handles deliberately. Wait for its real exit code; do not pipe verifier
  stages, inherit outer handles, sleep/retry, or suppress stderr.
- Windows Credential Manager is per-user and execution-context-bound. A
  restricted sandbox may return `credential_store_locked`; do not weaken or
  skip the test. Run the final Full verification from the authorized interactive
  Windows maintainer context where the same credential round trip is supported.
- Test-database column-slot exhaustion commonly appears when repeated migration
  lifecycle runs leave PostgreSQL unable to add another column even after old
  columns were dropped; related exhaustion symptoms can also include migration
  failures, lingering sessions, or inability to create temporary schema
  objects. Verify `TEST_DATABASE_URL` and live identity are exactly
  `second_brain_test`, close stale test processes, and rerun once. Recreating or
  dropping the test database requires separate explicit human approval; never
  substitute or touch `second_brain`.
