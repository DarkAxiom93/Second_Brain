# Windows developer scripts

Scripts target Windows PowerShell 5.1, resolve the repository relative to their
own location, use `.venv\Scripts\python.exe`, and keep environment changes in the
script process. They never create `.env`, run migrations on startup, call a
provider, or remove the PostgreSQL volume.

## Normal workflow

```powershell
.\scripts\dev-up.ps1
.\scripts\verify-databases.ps1
.\scripts\evaluate-retrieval.ps1 -BaselineCheck
.\scripts\audit-memory-maintenance.ps1
.\scripts\diagnose-system.ps1
.\scripts\manage-credential.ps1 status
.\scripts\frontend-setup.ps1
.\scripts\verify.ps1 -Mode Full
.\scripts\start-api.ps1 -Reload
.\scripts\frontend-dev.ps1
.\scripts\dev-down.ps1
.\scripts\copy-chat-handoff.ps1
```

## Explicit local launcher

`start-second-brain.ps1` and `stop-second-brain.ps1` serialize operations with a
repository-local lock and retain only verified launcher ownership. Healthy
pre-existing services may be reused but never become launcher-owned. Start does
not install dependencies, run migrations, start schedulers, or call providers.

```powershell
.\scripts\start-second-brain.ps1
.\scripts\start-second-brain.ps1 -NoBrowser
.\scripts\start-second-brain.ps1 -StartDockerDesktop
.\scripts\stop-second-brain.ps1
```

Shortcut installation is a separate current-user action. Preview it before the
explicit install; neither command launches the application:

```powershell
.\scripts\install-desktop-shortcuts.ps1 -WhatIf
.\scripts\install-desktop-shortcuts.ps1
```

`verify.ps1 -Mode Quick` is the local loop. With no reliable repository-wide
unit/integration marker, it collects root-level tests while deselecting exactly
the one diagnostics-script test that requires live `second_brain_test`; the
containing file's other tests remain included. `-SkipDatabase` is allowed only
with Quick for documentation preflight and is never final approval. Full keeps
the complete suite and remains authoritative. `start-api.ps1`
does not start Docker or migrate the database. Its optional `-DatabaseUrl`
override exists for identity/refusal testing and is never printed.

Each `verify.ps1` run passes one unique GUID-named directory under the Windows
temporary root to every pytest stage with `--basetemp`. The run cleans up only
that exact validated directory, including on failure; concurrent runs do not
share it, and inaccessible default `pytest-of-<username>` roots are not touched.

`frontend-setup.ps1` runs locked `npm ci` inside `frontend/` and never installs
globally. After starting PostgreSQL and FastAPI, run `frontend-dev.ps1` in a
separate terminal; it serves `http://127.0.0.1:5173` by default and accepts an
optional `-Port`. It never starts Docker or the backend. Run
`verify-frontend.ps1` for isolated ESLint, TypeScript, non-watch Vitest, and
production-build stages. Full project verification invokes it automatically
but never installs dependencies.

`verify.ps1` launches every external verification stage through the shared
Windows PowerShell 5.1-compatible isolated-process helper. The helper redirects
all three standard streams, drains stdout and stderr concurrently, waits for
completion, then closes stdin and disposes the process while preserving the
real exit code and output. Maintainers must not mix native
PowerShell pipelines or inherited host handles into this lifecycle. Run the
focused process checks with:

```powershell
powershell.exe -NoLogo -NoProfile -NonInteractive `
  -File .\scripts\tests\verify-process.ps1
```

PowerShell processes launched inside pytest use the separate test-only helper
in `tests/powershell.py`. It captures stdout and stderr in unique owned files so
nested children never depend on the outer verifier's redirected handles. This
does not change production script behavior or the outer isolated-process
lifecycle.

## Narrow smoke cleanup

Capture the exact UUID and unique temporary name during the same smoke run.
Dry-run first:

```powershell
.\scripts\cleanup\Remove-SmokeSource.ps1 `
  -SourceId "00000000-0000-0000-0000-000000000000" `
  -ExpectedName "checkpoint-smoke-placeholder" `
  -ExpectedDocuments 1 -ExpectedChunks 1 -ExpectedRuns 1 -ExpectedProposals 1
```

After reviewing the checks, explicit human approval is still required before
execution:

```powershell
.\scripts\cleanup\Remove-SmokeSource.ps1 `
  -SourceId "00000000-0000-0000-0000-000000000000" `
  -ExpectedName "checkpoint-smoke-placeholder" `
  -ExpectedDocuments 1 -ExpectedChunks 1 -ExpectedRuns 1 -ExpectedProposals 1 `
  -Execute
```

The tool refuses unsafe database identity, name/count mismatches, Memory links,
and protected-row changes. It accepts no wildcard, name-only, arbitrary-table,
or unbounded-delete mode.

## Operational diagnostics

`diagnose-system.ps1` defaults to the verified `second_brain` database. Add
`-UseTestDatabase` only for `second_brain_test`, `-OutputPath` for new JSON
output, or `-ApiBaseUrl` for credential-free loopback `/health` and `/ready`
probes. It returns zero only when all required checks pass. Warnings do not
cause failure. Database work is transaction-enforced read-only; provider
configuration is inspected without provider resolution or network calls.

## Agent Run recovery

`recover-agent-run.ps1` with no arguments performs a bounded read-only stale
scan and prints only safe Run IDs, states, classifications, ordinals/attempts,
and timestamps. Supply exactly one `-RunId <uuid>` to synchronously reconcile
that Run. This recovery path has no bulk mutation, automatic startup invocation,
worker, lease, or background recovery. The command accepts only the live
verified `second_brain` database on `127.0.0.1`.

## Connector credential store

`manage-credential.ps1` uses the current Windows user's Credential Manager. Use
`install` to enter a credential through a non-echoing prompt and receive an
opaque reference. Use `replace <reference>` to overwrite only that exact entry,
`revoke <reference>` to delete only that exact entry, and `status` for a
content-free capability check. The command never accepts a secret argument and
never prints a secret. Credential Manager is outside Project export and
application backups; an OS or machine backup may separately include protected
credentials.

## Google Calendar credential prerequisite

Set the non-secret desktop OAuth client ID as `GOOGLE_OAUTH_CLIENT_ID`, then use
the system-browser installed-app flow. These commands do not request Calendar
data and never print OAuth tokens or authorization material:

```powershell
.\scripts\manage-google-calendar-credential.ps1 authorize
.\scripts\manage-google-calendar-credential.ps1 status <credential-reference>
.\scripts\manage-google-calendar-credential.ps1 reauthorize <credential-reference>
.\scripts\manage-google-calendar-credential.ps1 revoke <credential-reference>
```

## Automation scheduler

`run-automation-scheduler.ps1` runs exactly one operator-started bounded tick
against the verified live `second_brain` database. Agent Automation and
connector refresh occurrences remain separately owned. Connector schedules
default to draft and never create Agent Runs or imports. The process never
starts with FastAPI.

## Retrieval evaluation

`evaluate-retrieval.ps1` runs the deterministic, transaction-rolled-back
retrieval dataset only against `second_brain_test`. See
`docs/RETRIEVAL_EVALUATION.md` for metrics, baseline policy, and optional JSON
output.

## Memory maintenance audit

`audit-memory-maintenance.ps1` defaults to the verified `second_brain`
development database and supports `-TestDatabase`, `-DetailLimit 0..1000`, and
optional `-OutputPath`. It prints a compact summary and writes JSON only when
requested. Parsed and live identity must match before queries. The transaction
is database-enforced read-only; the command has no mutation, repair, Docker, or
provider mode.
## Project export

`export-project.ps1` creates a new, private `.sbexport` package for one Project.
It refuses invalid UUIDs, unsafe database identity, missing parent directories,
and existing output files. Add `-UseTestDatabase` only for the verified
`second_brain_test` database. See `docs/PROJECT_EXPORT_FORMAT.md`.
# Project import

Validate a private version-1 Project bundle and the development target without
writing:

```powershell
.\scripts\import-project.ps1 -BundlePath C:\backup\project.sbexport
```

Use `-UseTestDatabase` only for `second_brain_test`. A restore additionally
requires `-Execute -ExpectedProjectId <manifest-uuid>`. Import rejects every
conflict and commits the complete graph once or rolls it all back.
