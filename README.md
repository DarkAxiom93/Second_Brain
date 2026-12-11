# Second Brain

**A local-first personal knowledge system for turning source material into reviewed, searchable, evidence-backed knowledge.**

[![Latest release](https://img.shields.io/github/v/release/DarkAxiom93/Second_Brain?label=release)](https://github.com/DarkAxiom93/Second_Brain/releases/tag/v1.7.0)
[![Second Brain CI](https://github.com/DarkAxiom93/Second_Brain/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DarkAxiom93/Second_Brain/actions/workflows/ci.yml)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.140-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111)](https://react.dev/)
[![PostgreSQL + pgvector](https://img.shields.io/badge/PostgreSQL_16-pgvector-4169E1?logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)

Second Brain is a local-first personal knowledge management application. It combines structured **Memories**, source-backed retrieval, evidence-backed **Answers**, and bounded **AI Agents** in a loopback-only workspace for one trusted maintainer. The result is a practical knowledge base with semantic search and RAG-style retrieval—without handing a model unrestricted control of your computer.

[**V1.7 release**](https://github.com/DarkAxiom93/Second_Brain/releases/tag/v1.7.0) · [**V1.7 release notes**](docs/LOCAL_V1_7_RELEASE_NOTES.md) · [**Local runbook**](docs/LOCAL_V1_RUNBOOK.md) · [**Architecture**](docs/ARCHITECTURE.md) · [**Known limitations**](docs/KNOWN_LIMITATIONS.md)

<p align="center">
  <img src="docs/assets/screenshots/dashboard.png" alt="Second Brain local dashboard showing healthy API and PostgreSQL readiness" width="1200">
</p>

## What you can do

The core workflow keeps source material, model suggestions, reviewed knowledge, and agent activity visibly separate.

| Area | Current Local V1 capabilities |
| --- | --- |
| Organize | Group knowledge into Projects and maintain structured, provenance-linked Memories. |
| Ingest | Create Sources and ingest TXT, PDF, or JSON content into auditable documents and chunks. |
| Review | Generate source-backed Memory proposals, inspect their evidence, approve or reject them, then promote approved proposals explicitly. |
| Retrieve | Search active Memories with lexical, semantic, or hybrid retrieval; explained search shows deterministic channel ranks and signals. |
| Answer | Ask stateless questions over bounded Memory retrieval and receive evidence-backed Answers with citations. |
| Move data | Export a Project to a private versioned bundle, validate an import without writing, and execute only conflict-free imports. |
| Use Agents | Manually run bounded plans, use a read-only Research Agent, review advisory Memory Curator proposals, and inspect explicit Approvals. |
| Automate | Define one-time, daily, or weekly Automations for fixed Daily Brief and Project Watch Agents, using safe `create_only` or explicit `automatic_read_only` execution. |
| Use external context | Configure selected GitHub repositories with an OS-protected credential reference, refresh repository metadata/issues/pull requests through fixed GET-only reads, browse quarantined history, and explicitly import one current item into audited Sources. |
| Review Calendar context | Authorize one Google account with exactly OpenID identity and read-only event scopes, allowlist exact calendars, manually refresh bounded minimized event snapshots, and browse current/stale history without Calendar writes, imports, scheduling, or Agent access. |
| Capture and triage | Save inert text quickly into an explicitly unassigned or exact Project scope, then browse, search, edit, reassign, discard/restore, and explicitly convert it into one scope-bound audited Source. |

Second Brain also includes explicit Memory supersession, expiration, quality refinement, embedding maintenance, local diagnostics, and maintenance audits. Provider-backed features require locally configured credentials; lexical search and the rest of the deterministic application remain available without them.

## See it in action

### Explained hybrid search

Lexical and semantic retrieval can be combined through hybrid search. Per-channel ranks, signals, and Reciprocal Rank Fusion contributions show why the backend ordered each result.

<p align="center">
  <img src="docs/assets/screenshots/hybrid-search.png" alt="Hybrid Memory search results with lexical and semantic ranking signals and RRF contributions" width="1200">
</p>

### Evidence-backed answers

Answers retrieve a bounded set of Memory evidence and render supporting citations alongside the generated response. The workflow is stateless: questions, answers, citations, and retrieval history are not persisted.

<p align="center">
  <img src="docs/assets/screenshots/evidence-backed-answer.png" alt="Stateless generated Answer with cited supporting Memory evidence and retrieval ranks" width="1200">
</p>

## Agents and Automations: safety by design

Second Brain treats model output and retrieved content as untrusted data. Agents do not receive a terminal, a browser, database access, or a general-purpose tool interface. Instead, every Run passes through application-owned policy, a versioned tool registry, strict schemas, bounded plans, and durable audit state.

- Manual Agents remain explicitly initiated. A separate operator-started scheduler may trigger only the fixed `daily_brief` v1 and `project_watch` v1 Agents.
- Automations default to `create_only`; `automatic_read_only` is an explicit opt-in and cannot grant write, propose, or Approval authority.
- The Research Agent is read-only and can use only scoped, application-owned read Tools.
- The Memory Curator is advisory and can create only immutable `memory.update` proposals.
- A human explicitly approves or rejects proposed actions; V1.2 cannot execute a proposal.
- Agents cannot write autonomously or run arbitrary shell, Python, SQL, filesystem, browser, or network operations.
- Connectors are quarantined read-only context only. Agents cannot access them,
  and no connector can write externally or import automatically.
- The supported deployment remains loopback-only for one trusted maintainer, with no remote or multi-user trust boundary.

These are deliberate authority limits, not accidental gaps: the model cannot grant itself new tools or permissions. See the [Agent threat model](docs/AGENT_THREAT_MODEL.md) for the trust boundaries, invariants, and deterministic security gates.

## Architecture

The application is deliberately compact: a React/Vite browser client talks to a loopback FastAPI API, which persists data through synchronous SQLAlchemy sessions in PostgreSQL 16 with pgvector. The bounded Agent Runtime lives inside the application boundary and can invoke only allowlisted application reads.

```mermaid
flowchart TB
    UI[Browser<br/>React + Vite] -->|/api over loopback| API[FastAPI local API]
    API --> ORM[SQLAlchemy 2]
    ORM --> DB[(PostgreSQL 16<br/>+ pgvector)]

    UI -->|manual Run / review| AR[Bounded Agent Runtime]
    AR -->|strict plan + policy| TOOLS[Application-owned<br/>read Tools]
    TOOLS --> API
    AR -->|immutable proposal| APPROVAL[Human Approval review<br/>no execution]
```

There is no authentication or cloud boundary. Keep Vite, FastAPI, and PostgreSQL bound to their documented loopback addresses.

## Quick start on Windows

Prerequisites: CPython 3.12, Node.js 22.22+ with npm 10+, Docker Desktop using Linux containers and Compose v2, Git, and Windows PowerShell 5.1+.

```powershell
git clone https://github.com/DarkAxiom93/Second_Brain.git
Set-Location Second_Brain

& 'C:\path\to\Python312\python.exe' -m venv .venv
& '.\.venv\Scripts\python.exe' -m pip install -e '.[dev]'
& '.\.venv\Scripts\python.exe' -m pip check
.\scripts\frontend-setup.ps1

.\scripts\dev-up.ps1
.\scripts\verify-databases.ps1
& '.\.venv\Scripts\python.exe' -m alembic current
& '.\.venv\Scripts\python.exe' -m alembic heads
& '.\.venv\Scripts\python.exe' -m alembic check
```

The development database must resolve both in configuration and live as `127.0.0.1:5433/second_brain`; the separate test database must be `second_brain_test`. The sole migration head is `0017_capture_items`. Never downgrade the development database or delete its named volume.

Then open two additional PowerShell terminals at the repository root:

```powershell
# Terminal 2
.\scripts\start-api.ps1
```

```powershell
# Terminal 3
.\scripts\frontend-dev.ps1
```

Open <http://127.0.0.1:5173>. The complete safe setup, migration verification, backup, shutdown, troubleshooting, and recovery procedures are in the [local runbook](docs/LOCAL_V1_RUNBOOK.md).

After setup and migration verification are already complete, the explicit Windows
launcher can start and stop the local application without installing dependencies
or running migrations:

```powershell
.\scripts\start-second-brain.ps1
.\scripts\stop-second-brain.ps1
```

Use `-NoBrowser` on Start when no browser should be opened. If Docker Desktop is
not already available, its startup remains an explicit opt-in with
`-StartDockerDesktop`. Desktop shortcuts are never installed implicitly; preview
and then explicitly install the current-user Start and Stop shortcuts with:

```powershell
.\scripts\install-desktop-shortcuts.ps1 -WhatIf
.\scripts\install-desktop-shortcuts.ps1
```

To run one explicit bounded Automation scheduler tick:

```powershell
.\scripts\run-automation-scheduler.ps1
```

The command materializes and claims bounded due work, creates or reuses at most
one Agent Run per occurrence, reconciles committed state, and coordinates only
explicit `automatic_read_only` Daily Brief or Project Watch work. `create_only`
remains the default. The command is one operator-started tick and never runs from
API startup.

The same explicit tick processes enabled connector refresh schedules through
separately owned connector occurrences. New schedules remain disabled drafts
until explicitly enabled. Scheduled refresh does not run an Agent or import
content.

## Current release

### [v1.7.0 — Second Brain Local V1.7](https://github.com/DarkAxiom93/Second_Brain/releases/tag/v1.7.0)

V1.7 is the current published release. It adds a durable Capture & Triage Inbox
with explicit Project or Unassigned scope, revision-aware lifecycle operations,
atomic idempotent Source conversion, frozen provenance, and scoped Source
reopening. Capture text remains inert and outside retrieval, Context Hub,
Agents, Tools, Automations, models, providers, and reviewed knowledge until an
operator explicitly converts it. V1.6.0 is the preceding recovery release.

Release commit: [`64769f6c33be85542ddb5e4a761d246bd19ebf6e`](https://github.com/DarkAxiom93/Second_Brain/commit/64769f6c33be85542ddb5e4a761d246bd19ebf6e)

Read the [V1.7 release notes](docs/LOCAL_V1_7_RELEASE_NOTES.md) for its exact
Capture boundary, verification, recovery guidance, and deliberate omissions.

### Preceding recovery release: [v1.6.0 — Second Brain Local V1.6](https://github.com/DarkAxiom93/Second_Brain/releases/tag/v1.6.0)

V1.6 introduced the Unified Read-only Context Hub and remains the supported
preceding application recovery point. Do not run it against or downgrade the
V1.7 development database; follow the release notes and runbook recovery rules.

## Current limitations

- Second Brain is a trusted, single-maintainer local application with no authentication, remote access, synchronization, or multi-user isolation.
- Provider-backed proposal generation, embeddings, semantic/hybrid retrieval, and successful generated Answers require local provider credentials.
- Agents remain bounded. Automatic execution is limited to explicit opt-in fixed read-only Daily Brief and Project Watch definitions; connectors grant no Agent access, autonomous Approval, external write, or proposal execution.
- GitHub context is limited to explicitly selected repositories and repository metadata, issues, and pull requests. Credentials require operator-managed expiry, replacement, and revocation; complete provider-side PAT grants are not observable through the bounded API.
- Answers are stateless; questions, answers, citations, and conversation history are not persisted.
- Project bundles are sensitive and unencrypted, exclude Agent and Approval state, and support validation-first, conflict-free import only—never merge or overwrite.
- Maintenance is explicit and advisory; there is no automatic repair, expiration processing, or re-embedding.
- Capture supports text only. It has no file/image/OCR/voice/URL capture, global hotkey, clipboard monitoring, automatic classification, tasks/reminders, background processing, or physical purge/delete.

See [Known limitations](docs/KNOWN_LIMITATIONS.md) for the complete, candid boundary list.

## Documentation

| Guide | What it covers |
| --- | --- |
| [Local runbook](docs/LOCAL_V1_RUNBOOK.md) | Supported Windows setup, verification, backup, shutdown, and recovery. |
| [Architecture](docs/ARCHITECTURE.md) | System topology, components, persistence, boundaries, and transactions. |
| [V1.2 release notes](docs/LOCAL_V1_2_RELEASE_NOTES.md) | Release inventory, safety boundary, and recovery notes. |
| [V1.3 release notes](docs/LOCAL_V1_3_RELEASE_NOTES.md) | Published Automation inventory, verification, recovery, and deferred scope. |
| [V1.4 release notes](docs/LOCAL_V1_4_RELEASE_NOTES.md) | Published read-only connector inventory, evidence, recovery, and residual risks. |
| [V1.5 release notes](docs/LOCAL_V1_5_RELEASE_NOTES.md) | Published read-only Calendar inventory, privacy boundary, and recovery guidance. |
| [V1.6 release notes](docs/LOCAL_V1_6_RELEASE_NOTES.md) | Published Context Hub inventory, boundaries, startup, and rollback guidance. |
| [V1.7 release notes](docs/LOCAL_V1_7_RELEASE_NOTES.md) | Published Capture & Triage workflow, boundaries, migration, backup, and recovery guidance. |
| [Known limitations](docs/KNOWN_LIMITATIONS.md) | Current operational and product boundaries. |
| [Agent threat model](docs/AGENT_THREAT_MODEL.md) | Assets, trust boundaries, security invariants, and threat controls. |
| [Verification](docs/VERIFICATION.md) | Local verification requirements and release-authoritative checks. |
| [API conventions](docs/API_CONVENTIONS.md) | Public contract, transaction, privacy, and Agent API rules. |
| [Checkpoint history](docs/CHECKPOINTS.md) | Detailed implementation history for maintainers. |

## Project status

Second Brain Local V1.7 is the current published release and remains
intentionally local-first. Local V1.6 is the preceding recovery release.
Issues, feedback, and stars are welcome. The repository does not currently
define a formal contribution process; review the architecture, safety rules,
and checkpoint guidance before proposing changes.

For release-authoritative local verification, keep PostgreSQL and the separate test database running, then run:

```powershell
.\scripts\verify.ps1 -Mode Full
```

This checks database identities, Python dependencies, Ruff, mypy, the complete pytest suite, Alembic state, frontend lint/typecheck/tests/build, and `git diff --check`.
