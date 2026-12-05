# Architecture

Checkpoint 124 defines the documentation-only Local V1.8 **Personal Action &
Command Center** architecture in
[V1_8_PERSONAL_ACTION_COMMAND_CENTER_ROADMAP.md](V1_8_PERSONAL_ACTION_COMMAND_CENTER_ROADMAP.md)
and its closed
[V18-01-V18-18 threat model](V1_8_PERSONAL_ACTION_COMMAND_CENTER_THREAT_MODEL.md).
Phase A covers extraction reliability, Windows launch/stop/shortcut contracts,
English/Hebrew localization and bidi, installed-browser and Hebrew retrieval
acceptance, and Capture usability. Phase B plans manual Tasks, a reviewed
Capture-to-Task boundary, and deterministic read-only Command Center composition.
Detailed Task architecture is deferred to CP134. CP124 adds no executable change.

Second Brain is a local, Windows-hosted FastAPI application. PostgreSQL 16 with
pgvector runs in Docker Compose. Application persistence uses synchronous
SQLAlchemy 2 sessions and Alembic migrations; the current head is
`0018_extraction_reconciliation` (the published V1.7 recovery baseline remains
`0017_capture_items`).

Checkpoint 118 exposes the loopback-only Capture Inbox API over the CP117
persistence boundary. Every non-create operation carries exactly one current
Project or explicit-unassigned scope; database lookups combine identity and
scope. Bounded browse and PostgreSQL `simple` lexical queries use authenticated,
request-bound keyset cursors. Pending edits/reassignment and discard/restore
lock the scoped row, revalidate the observed revision and closed state, then
advance revision and `updated_at` atomically. Pending Capture content remains
excluded from Sources, Context Hub, Agents, Tools, Automations, search,
export/import, models, providers, and network behavior.

Checkpoint 119 adds explicit transactional Capture-to-Source conversion and a
read-only processed-Capture Source resolver. Conversion locks the exact scoped
Capture, reuses audited plain-text ingestion with fixed 2,000/200 chunking, and
atomically freezes the processed Capture's Project or explicit-unassigned scope
as the reverse binding for its one resulting Source. One common Source guard
preserves legacy/unbound behavior while requiring that immutable exact scope on
all Source/document/chunk paths; global Source APIs omit or reject capture-bound
data. Project export remains version 1 and excludes the Capture binding.

Checkpoint 120 adds the frontend-only Capture boundary. The application shell
provides a persistent `+ Capture` action and application-local `Ctrl+Shift+C`
shortcut, opening a labelled focus-trapped modal whose visible default is
explicit Unassigned. One logical submission keeps a strong idempotency key only
in memory and reuses it solely for an unchanged ambiguous retry. `/inbox`
browses one exact Project or explicit-unassigned scope and one closed state at a
time with submitted lexical search, 25-item pages, and memory-only opaque cursor
history. Detail and every mutation re-send the observed exact scope and positive
revision. Valid revision conflicts replace stale UI data but never replay an
action. Capture text is inert React text with bidi isolation and overflow
containment. Processed Sources are resolved through the scoped Capture resolver
and displayed in-page from that authorized projection; the unscoped Source
screen is never used for a capture-bound Source. There is no polling, browser
persistence, backend contract change, migration, or additional authority.

Checkpoint 121 adds test/evaluation evidence only. One code-owned, ordered
CAP01-CAP18 manifest maps exactly 44 unique executable nodes and rejects missing,
renamed, duplicate, non-assertive, skipped, xfailed, todo, or conditionally
skipped coverage. Marked PostgreSQL evidence fails closed unless the live target
is exactly `second_brain_test`; deterministic Capture isolation, replay,
transitions, conversion rollback/concurrency, stale updates, hostile input,
privacy, resource bounds, external and authority omission, export, protected
backup/recovery, reassignment, destructive-loss protection, and provenance are
evaluated without adding production capability or authority.

Checkpoint 122 adds joined acceptance evidence only. One real-route,
real-service, real-PostgreSQL journey proves the three exact Capture scopes,
Inbox lifecycle and conflict projection, idempotent conversion/replay, frozen
scoped Source reopening, explicit reviewed proposal/approval/promotion, and
restart persistence. The existing Capture frontend suite now also drives one
coherent Quick Capture-to-scoped-Source journey with hostile inert text. No
production code, API, schema, migration, dependency, or authority changes.

Checkpoint 123 hardens Local V1.7. Its executable test changes extend the
existing protected CAP15 backup/restore evidence to compare every persisted
public Capture field for pending, discarded, and processed rows while retaining
the exact processed Source/document/chunk graph, and establish ownership-safe
cleanup across the Capture security, Capture persistence, and Project import
integration modules. CP123-R1
updates the direct React Router runtime dependency and ESLint/typescript-eslint
development toolchain to patched compatible releases; it adds seven Router
regressions without changing production application source. The CAP01-CAP18,
joined acceptance, migration, restart, export/import, OAuth, Tool Registry, and
zero-authority boundaries remain unchanged. V1.7 was subsequently published.

Local V1 operation is defined by `LOCAL_V1_RUNBOOK.md`, with capability evidence
in `LOCAL_V1_ACCEPTANCE.md` and explicit deferrals in `KNOWN_LIMITATIONS.md`.
The stable recovery architecture is released as `v1.0.0` at commit
`a1bf40c0a27e9ee508e9bf1ab151b4665fbdba32`. The supported release topology
remains loopback Vite and FastAPI plus the named-volume PostgreSQL service;
there is no authentication or cloud boundary. All nine top-level UI routes are
functional. Local V1.1 is published as `v1.1.0` from exact commit
`88dffa90ff04cde4c57dcacbe2764b8a31b0c9ce`; `v1.0.0` remains the pre-V1.1
recovery point.

The additive V1.1 architecture is documented in
[V1_1_ROADMAP.md](V1_1_ROADMAP.md). It preserves this topology and data model,
isolates dependency remediation and non-authoritative CI, then adds one
read-only explained-search contract and its accessible UI. Checkpoint 57 is
complete at `f6b9260`; Checkpoint 58 consumes `POST /memories/search/explained`
locally. Checkpoint 59 is committed at `42fdfc8`; Checkpoint 60 is complete at
the V1.1 release commit. Existing
search responses and version-1 export/import remain compatible. No V1.1
migration is proposed.

Checkpoint 61 completed the documentation-only Local V1.2 Agent architecture at
`850cfd0a749b5de072b910203ba9906ab5270b40`. Checkpoint 62 completed the durable
five-table persistence foundation at
`3da0cdd875dc8af7a60fd8af5b6f9878be5a769a`. Checkpoint 63 completed the manually
initiated Agent Run create/retrieve/list/cancel API and strict internal state
transition service at `01832a94ae6f80bdacd0cd9301af3f294302e3e8`.
Repositories accept caller-owned
synchronous sessions and never commit. AgentRun row locks serialize revision and
event-sequence allocation, and child ownership derives scope from the Run.
Version-1 Project export/import excludes these tables. Checkpoint 64 completed
the immutable code-owned `agent-tools-v1` registry and pure fail-closed policy
resolver at `35950c60fd842a4ad022f130a3074ce8d21d9bbc`. Checkpoint 65 completed
strict structured planning at `1b32d91e62feb10efd5c2f2c241ee43b75b5b5e2`.
Checkpoint 66 completed synchronous ordered execution through exactly five
scoped application-owned reads at
`d4a3533282a8ed616fa0910fcea99b07b0f1b878`. Checkpoint 67 completed a closed retry
classifier, at most one global safe-read retry, terminal execution replay,
deadline/cancellation reconciliation, stale detection, and one explicit
synchronous operator recovery command at
`7b6c6bb8c4c67f9e8a5a34c363331bc94dbb094e`. Recovery is
never automatic; there is no worker, scheduler, lease, heartbeat, or startup
recovery. The architecture is in
[V1_2_AGENT_ROADMAP.md](V1_2_AGENT_ROADMAP.md) and
[AGENT_THREAT_MODEL.md](AGENT_THREAT_MODEL.md). The existing four Agent Run
operations remain unchanged, with two additive plan operations at
`POST /agent-runs/{run_id}/plan` and `GET /agent-runs/{run_id}/plan`. Planning
commits its claim before provider latency and validates the whole result before
atomically freezing pending Steps with `ready`. There is no generic transition
or child-entity API. Execution is exposed only at
`POST /agent-runs/{run_id}/execute` with its bounded projection at
`GET /agent-runs/{run_id}/execution`. Checkpoint 69 adds the explicit-refresh-only
Agent Runs UI at `/agents` and `/agents/:runId`; there is no approval execution,
Automation, connector, or external behavior. The registry contains exactly
seven version-1 read-only metadata definitions: `project.get`, `memory.get`,
`memory.search_explained`, `source.get`, `source_chunk.get`,
`operations.diagnostics`, and `maintenance.audit`. New Runs capture
`agent-tools-v1`; existing Runs retain their captured value. Only the first five
entity/search reads are executable by Runs; both operator aggregates remain
denied. Execution revalidates policy before each reservation, releases all Run
locks across Tool latency, and persists only safe summaries and evidence
references. The boundary
separates a manually initiated durable Agent Run from a future Automation that
would trigger a Run. Initial authority is read-only: models cannot grant
authority, tools are code-owned/versioned/schema-bounded, proposals require
exact immutable human review, and execute authority is unavailable. Schedulers,
workers, connectors, external writes, arbitrary execution, and remote or
multi-user operation remain outside V1.2.

Checkpoint 70 adds the immutable `research` version `1` Agent with `read`
authority and exactly the first five entity/search Tools. Retrieved content is
untrusted evidence, never instruction. Synthesis may cite only application-
supplied evidence IDs; exact Run/Step/Invocation ownership, nullable scope,
existence, and deterministic current entity version are revalidated before one
safe result event commits. Memory versions reuse the Checkpoint 68 target-version
helper. Empty evidence returns explicit insufficiency without provider
resolution. Research has no proposal, Approval creation, execute authority,
mutation, operator aggregate, external research, browser, or HTTP capability.

Checkpoint 71 adds one immutable `memory_curator` version `1` Agent with maximum
authority `propose`. It uses only `memory.get` and `memory.search_explained`
version 1 from the unchanged `agent-tools-v1` registry. Strict synthesis may
persist bounded cited findings and create only immutable `memory.update`
Approval Requests through the Checkpoint 68 foundation. Application code
derives all target, version, identity, risk, expiry, scope, and status fields;
neither the Run nor Approval review mutates a Memory or executes an action.

Checkpoint 72 is complete at
`45e940ec89b6cf3783ab2dc7cdfa837b6cbc3597`. It adds an executable T01-T24
security traceability gate and a
PostgreSQL-serialized maximum of 32 nonterminal Agent Runs. Capacity includes
`created`, `planning`, `ready`, `running`, and `awaiting_approval`; exact
idempotent replay is resolved first, terminal Runs release capacity, and a full
system rejects creation with a safe response. No queue, scheduler, worker, new
authority, migration, or Agent capability is introduced.

Checkpoint 73 local V1.2 end-to-end acceptance is complete at
`26c74cced438fd850907d593db5090719f6e861a`. Its accepted evidence is recorded
in `checkpoint-73-report.md`. Checkpoint 74 release hardening is complete at
`53d78f30c7e9ff4020179c57e286ad24980df6af` after human approval and successful
push CI run `32474664878` with zero artifacts. V1.2.0 remains intact as the
preceding published release from
`67e790f2f2c34b346773cddba385fa3f2db04a26`. V1.2.1 is the current published
patch release from `04e9db33dc0de7529b1599871c58cace6ed9f9e2`, with final
successful pre-release CI run `32559057246`. Its live-provider planning,
Research and Curator synthesis, and long-running frontend reliability hardening
preserve the existing authority boundary. V1.3 work remains additive and does
not alter the published V1.2.1 recovery boundary.

Checkpoint 75 completed the approved Local V1.3 architecture in
[V1_3_AUTOMATION_ROADMAP.md](V1_3_AUTOMATION_ROADMAP.md) and
[V1_3_AUTOMATION_THREAT_MODEL.md](V1_3_AUTOMATION_THREAT_MODEL.md). The minimal
planned model separates durable Automation definitions from immutable trigger
occurrences, local notification records, and existing bounded Agent Runs. It
uses typed schedules, unique occurrence identities, fenced leases, deterministic
UTC/IANA-timezone handling, and fixed read-only Daily Brief and Project Watch
Agents. Checkpoint 76 now adds only the inert three-table Automation persistence
foundation and caller-transaction-owned repository primitives. It adds no
scheduler, API, UI, Agent, registry, or authority change. Checkpoint 76 is
approved and complete after human review.

Checkpoint 77 adds the typed loopback Automation definition and lifecycle API,
closed code-owned schedulable catalog boundary, deterministic one-time/daily/
weekly UTC and IANA-timezone calculator, and calculation-only bounded preview.
Automation row locks and revision compare-and-set serialize edits and lifecycle
transitions. This checkpoint adds no migration, occurrence materialization,
scheduler, worker, Agent Run creation, provider/Tool call, UI, or execution
authority. Checkpoint 77 is approved and complete after human review.

The pre-Checkpoint 78 architecture remediation reserves every version of the
`daily_brief` and `project_watch` Agent-kind families until an exact version has
an explicitly installed fixed definition and dedicated Tool allowlist. Public
manual Run creation rejects reserved identities, while planning, execution, and
explicit recovery reject persisted reserved Runs before granting work. Internal
transaction-neutral Run creation remains available for future atomic scheduler
linking, but such Runs stay inert until a later fixed Agent-definition
checkpoint explicitly activates them.

Checkpoint 78 is approved and complete after human review. An explicit
operator-started one-tick command materializes at most 16 enabled due
Automations using deterministic `FOR UPDATE SKIP LOCKED`, advances each schedule
from its prior slot in the same transaction, claims bounded `create_only`
occurrences with opaque 60-second generation-fenced leases, and atomically
creates/links one capacity-checked Agent Run per occurrence. Runs remain
`created`; the reserved Agent gates prevent planning, execution, recovery,
provider, and Tool work. The scheduler is absent from FastAPI startup and does
not perform Agent planning or execution.

Checkpoint 79 is approved and complete after human review. Each explicit bounded
scheduler tick now uses PostgreSQL UTC time, reconciles exact linked Runs,
generation-fences only expired claims, and applies closed `skip`/`run_once`
catch-up without replay-all. Safe pre-link database setup failures reuse the
same occurrence with at most three attempts and deterministic capped backoff;
capacity deferral consumes no failure attempt. Ambiguous outcomes and exhausted
retries become content-free durable operator-visible failures. Linked Runs are
never replaced and the scheduler still performs no Agent planning, execution,
provider, Tool, or manual Agent recovery operation.

Checkpoint 80 is approved and complete after human review. It adds a reusable
automatic-read-only coordinator over the existing durable Agent Run planning
and execution services plus an explicit revision-aware execution-mode action.
Eligibility requires an exact fixed code-owned read definition, current
registry/policy/scope identity, and the one linked Run; short validation and
reconciliation transactions bracket all provider and Tool latency. Production
eligibility remains deliberately empty, so `daily_brief` and `project_watch`
remain reserved and ordinary ticks perform no automatic provider or Tool work.

Checkpoint 81 is approved and complete after human review. It adds bounded safe
occurrence-history and local notification-inbox APIs plus the accessible
Automations list, draft creation, detail/edit, lifecycle, schedule preview,
history, linked-Run navigation, and notification inbox UI. Mutations remain
revision-aware with explicit authoritative refresh after conflict. Notifications
are content-free local records with atomic idempotent mark-read; there is no
polling, browser persistence, service worker, OS notification, or external
delivery. Production automatic eligibility remains empty and no fixed Agent is
installed.

Checkpoint 82 implements the scheduled-only `daily_brief` version `1` Agent as
the sole production Automation Agent identity. Its fixed label-free goal,
read-only five-Tool allowlist, exact nullable Project scope, versioned evidence,
bounded cited synthesis, safe Run projection, and content-free successful-run
notification reuse the existing Agent Runtime and Checkpoint 80 coordinator.
Its Daily Brief-specific application-event projection reads at most five recent
terminal `AutomationOccurrence` records in the exact nullable Project scope and
exposes only a code-owned event kind, occurrence UUID/version, terminal and
scheduled timestamps, and fixed Agent identity. Labels, raw Agent events,
notifications, leases, keys, provider/Tool content, prompts, and mutation data
remain unavailable. `project_watch` remains reserved and unimplemented.
Checkpoint 82 is approved and complete after human review.

Checkpoint 83 implements scheduled-only `project_watch` version `1` as the
second and only other production Automation Agent identity. It requires one
exact non-null Project and uses a fixed label-free goal, the existing five read
Tools, and a closed Project/Memory change projection. The application derives
the deterministic `(lower, upper]` window from durable Automation occurrence
facts: the current canonical scheduled instant is the upper bound, and the
lower bound is the prior successfully completed Project Watch occurrence's
scheduled instant or a bounded seven-day first-run value. Only a completed
linked Run with a persisted Project Watch result advances the predecessor.
Results are bounded cited `changes_found` findings or a durable
`no_meaningful_change`. Checkpoint 83 is approved and complete after human
review.

Checkpoint 84 is approved and complete after human review. Its deterministic
A01-A18 manifest, adversarial corpus, PostgreSQL concurrency/fault gates,
notification privacy checks, and complete-row protected-domain snapshots add
release evidence without changing production behavior. Checkpoint 85 is also
approved and complete: its joined acceptance proves both fixed Agents through
the loopback API, scheduler, Agent Runtime, history, notification, and UI
contracts without duplicate occurrences or Runs. Checkpoint 86 is
documentation-and-evidence-only release hardening for candidate `v1.3.0`; no
tag or GitHub Release has been created.

Checkpoint 91 implements one explicit synchronous manual GitHub refresh for an
enabled, revision-matched ConnectorAccount. The production transport is fixed to
GET requests against `https://api.github.com` for authenticated-user identity,
exact configured repository metadata, issues, and pull requests only. Claims
commit before credential or network latency, PostgreSQL advisory locking
serializes the global active-sync cap of four, and every validated page commits
quarantined ExternalItem revisions in a short fenced transaction. No connector
content is available to Agents or Automations, no deletion inference or import
exists, and Tool Registry/export identities remain unchanged.

Checkpoint 92 adds account-and-exact-scope-bound browsing of only the latest
quarantined ExternalItem revision, with explicit bounded history reads, closed
type/state filters, opaque filter-bound keyset cursors, typed normalized public
content, and application-derived canonical GitHub links. A fully exhausted
manual refresh reconciles only latest exact identities in its captured scope:
observed identities are current and absent identities become stale. Incomplete
or failed runs infer no absence. There is no deletion, import, Agent/Automation
access, transport expansion, or migration.

Checkpoint 93 adds one explicit, network-free preview/confirm action that copies
exactly one current latest ExternalItem revision into the audited local
Source/SourceDocument/plain-text chunk boundary. The additive
`external_item_imports` relationship permanently binds the exact quarantined
revision to its resulting document; database uniqueness and an ExternalItem row
lock provide revision-specific idempotency. Disabled or revoked accounts retain
this historical import capability because no credential or provider access is
performed. Import creates no Memory, proposal, Approval, Agent, or Automation
state, and connector provenance remains excluded from Project export v1.

Checkpoint 95 is approved and complete after human review. Its code-owned C01-C18
manifest, hostile-content/configuration corpus, credential/export/schema scans,
PostgreSQL connector evidence, and focused frontend gate add deterministic
release evidence without changing production behavior or authority. Checkpoint
96 is approved and complete at
`49f6eaa78f2a1a27bf5e48d6d845c0f082e10d6f`; its joined acceptance proves the
credential-reference, configuration, manual refresh, quarantine/reconciliation,
single-item import, optional scheduling, restart, failure, isolation, and UI
journeys with fake credential and GitHub boundaries. Checkpoint 94's connector
scheduler remains disabled by default, creates no Agent Run, and never imports.
The stable Local V1.4 boundary remains `agent-tools-v1`, Project export
`second-brain-project-export` version `1`, and Alembic
`0014_connector_refresh_schedules`.
Checkpoint 97 Local V1.4 release hardening is approved and complete after human
review. After that approval, Local V1.4 was published as `v1.4.0`, titled
**Second Brain Local V1.4**, from exact release commit
`c02a8ccb4b0b93a2fb73f23c112344b69eaac39a`. It is the current published
release; `v1.3.0` remains the preceding documented recovery release.

Checkpoint 68 is complete at
`1bc90b4339bd5466fda10e5d04711e3f025a0e01`. Its four additive Approval APIs create,
list, retrieve, and human-review immutable `memory.update` proposals using the
existing CP62 persistence. Creation derives the exact scoped target version,
canonical payload hash, bounded preview/evidence/risk, expiry, and execution
identity server-side. Review serializes Approval, Run, and target locks; expiry
becomes `expired`, target or scope drift becomes `superseded`, and exact
same-decision replay is write-free. Approval never changes a Memory, invokes a
Tool, transitions a Run, consumes the frozen execution identity, or grants
write/execute authority.

The Checkpoint 56 CI workflow is an early regression signal on pull requests to
`main`, pushes to `main`, and manual dispatch. Its Windows runner performs the
established non-database Quick path and locked frontend checks without secrets,
write permission, PostgreSQL, Docker, artifacts, publishing, or deployment.
It does not replace the release-authoritative local
`.\scripts\verify.ps1 -Mode Full` workflow or its database and acceptance gates.

A client-only React and TypeScript application lives in `frontend/`. Vite serves
the local development UI and proxies `/api/*` to the existing loopback FastAPI
routes after removing `/api`. The browser uses same-origin relative requests by
default, so the backend requires no CORS changes. The initial dashboard reads
only `/health` and `/ready`. Projects uses the existing paginated list and
creation contracts plus read-only single-Project retrieval; its routes provide
list, creation, and detail screens. Sources uses paginated list and creation
contracts, read-only single-Source retrieval, and the existing Source-to-Memory
relationship listing for safe provenance detail. Source detail also lists its
persisted document, links to explicit JSON/TXT/PDF ingestion, and provides a
read-only paginated chunk browser. Proposals provides explicit SourceDocument-triggered
generation, a filtered paginated review queue, evidence/provenance detail, human
approval or rejection, and separate explicit promotion. Memories provides
persisted-field filtering and pagination, safe detail provenance, explicit
quality/supersession/expiration actions, and read-only quality advisories.
Search provides explicit lexical, semantic, and hybrid retrieval through the
additive explained-search contract, preserves backend ordering and global ranks,
and presents validated channel signals as ordering aids. Answers provides an
explicit stateless question workflow through the existing answer contract,
preserves returned citation order, and links returned public Memory IDs without
follow-up requests. Settings is a local operations dashboard over
health, readiness, safe diagnostics, aggregate maintenance findings, and
embedding coverage. It also provides explicit, loopback-only version-1 Project
export, import validation, and conflict-free import execution. Bundles stream
through exact temporary files; validation remains read-only and execution owns
one atomic commit. It exposes no repair, migration, or embedding control.
The frontend has no authentication, persistent browser storage,
service worker, or provider integration.

## Components and data

- `Project` groups Memories and proposal work.
- `Memory` is the reviewed knowledge record. `Source` and `MemorySource` provide
  normalized provenance links.
- `MemoryEmbedding` stores the optional current provider/model embedding outside
  `Memory`.
- `SourceDocument` stores TXT/PDF ingestion metadata and extracted text;
  `SourceChunk` stores ordered evidence ranges.
- `MemoryExtractionRun` records a deterministic AI extraction attempt;
  `MemoryExtractionOperation` binds a caller-known UUID to exactly one run
  attempt, Source/document, authoritative Source scope, provider/model/prompt
  version, and canonical input hash. The binding is committed before provider
  latency, and attempt equality fences stale finalizers from later retries.
  `MemoryProposal` stores immutable evidence snapshots and review state.
- Memory retrieval supports lexical PostgreSQL text search, semantic pgvector
  search, and hybrid Reciprocal Rank Fusion (RRF).
- The additive explained-search projection exposes only one-based global result
  and channel ranks, six-decimal bounded lexical/semantic signals, and hybrid
  RRF contributions with `k=60`. Ranking, filtering, fusion, ordering, and
  pagination remain in one bounded SQL statement. Lexical mode never resolves
  an embedding provider; semantic and hybrid modes preserve existing safe
  provider behavior. Queries, embeddings, results, and history are not stored.
- Evidence-backed answers are stateless, read-only operations over one bounded
  active-Memory retrieval. A strict answer provider may cite only deterministic
  evidence labels; questions, answers, prompts, and retrieval history are not
  persisted.
- Memory quality detection performs advisory, read-only exact and similar
  candidate classification within one project. It may read existing embeddings
  only when provider, model, and dimensions match, but never generates them or
  modifies a Memory. Exact equality is queried independently; advisory similar
  discovery uses bounded relevance-ranked lexical and semantic pools.
- Contradiction detection reuses those same scoped, bounded candidate pools and
  reports only deterministic English explicit-negation or opposing-boolean-state
  pairs whose remaining normalized proposition anchors match exactly. It is
  advisory, non-exhaustive, provider-free, and never persists its results.
- Memory supersession is an explicit human action between two existing active
  Memories in equal nullable project scope. It preserves provenance and content,
  supports acyclic predecessor chains, and atomically marks only the older row
  superseded while linking the active replacement. Deterministic row locking
  enforces one direct successor and idempotent concurrency without automatic
  contradiction resolution.
- Memory expiration is an explicit human action on one active Memory. A row lock
  makes the active-to-expired transition idempotent under concurrency; the
  operation preserves an existing past expiration timestamp and replaces a null
  or future timestamp with the request's captured UTC time. No scheduler changes
  status merely because `expires_at` passes.
- Memory quality refinement is an explicit human action on one active Memory.
  A row lock serializes partial or complete confidence/importance updates;
  equal requests write nothing. No provider, automatic scoring, or retrieval
  ranking policy participates.
- Batch Memory embedding generation is an explicit synchronous action over at
  most 50 active Memories that lack embeddings. Project, unassigned, and all
  scopes select deterministically by creation time and UUID. One ordered
  provider request is validated before deterministic row locks recheck status
  and existing embeddings; successful inserts commit atomically, concurrent
  winners remain unchanged, and newly inactive rows are skipped. Empty batches
  resolve no provider. Existing embeddings are never replaced, and no
  background generation or re-embedding occurs.
- Batch Memory re-embedding is a separate explicit synchronous action over at
  most 50 active Memories that already have embeddings. Stale selection compares
  the canonical input hash and configured provider, model, and dimensions;
  forced-all selection replaces every eligible in-scope row. SQL selects in
  creation-time and UUID order, one validated provider batch runs without row
  locks, and deterministic locks then recheck eligibility before atomic in-place
  replacement. Embedding identity and creation time are preserved. Missing
  embeddings are never created, and no scheduled or background re-embedding
  occurs.
- Memory maintenance auditing is a developer-only, point-in-time, read-only
  operation. It captures one UTC instant, aggregates status/project assignment,
  and reports bounded creation-time/UUID-ordered IDs for missing or stale active
  embeddings, due/future active expiration timestamps, inconsistent expired
  state, and non-active embeddings. Staleness reuses the controlled
  re-embedding SQL predicate. Parsed/live database identity and a database
  read-only transaction prevent accidental writes; no provider is resolved.
- AI generation produces proposals. Human approval and explicit promotion are
  separate actions; only promotion creates a `Memory` and `MemorySource`.
- Project export is an explicit maintainer-only, read-only operation. It streams
  one project-scoped graph from a repeatable-read PostgreSQL snapshot into the
  checksummed `second-brain-project-export` version 1 private bundle.
- Project import is an explicit maintainer-only operation. It validates a
  complete version-1 bundle and target conflicts before dependency-safe inserts
  in one transaction. Validation-only is read-only; restore never merges,
  overwrites, remaps, repairs, or calls a provider.
- Operational diagnostics are an explicit local, read-only command. One captured
  UTC instant covers runtime/configuration identity, PostgreSQL and pgvector,
  Alembic consistency, required tables, and safe aggregate counts. Provider
  configuration is inspected without resolution or network calls; optional API
  probes are restricted to credential-free loopback targets.
- `GET /operations/diagnostics` reuses the established configuration, PostgreSQL,
  pgvector, Alembic, required-table, and aggregate-count checks inside the request
  session's database-enforced read-only transaction. Its public contract removes
  the target database and all diagnostic metadata; each check exposes only its
  ID, category, status, and safe message.
- `GET /operations/maintenance-audit` reuses the established audit with a zero
  detail limit and exposes aggregate status and finding counts only. Memory UUID
  samples and truncation details remain private. The underlying audit has no
  Project-scoped contract, so the route accepts no Project filter.
- `POST /operations/project-exports/{project_id}` streams the established
  deterministic bundle as a private attachment. `POST
  /operations/project-imports/validate` and `/execute` accept bounded raw bundle
  bodies. All three require the direct loopback client and a distinct exact
  operation header, ignore forwarded-client headers, return `no-store`, and
  remove only their request-owned temporary file.

```mermaid
flowchart LR
  S[Source] --> D[SourceDocument] --> C[SourceChunk]
  C --> R[MemoryExtractionRun] --> P[MemoryProposal]
  P --> H[human review] --> X[explicit promotion] --> M[Memory]
  M --> MS[MemorySource]
  M --> E[optional MemoryEmbedding]
  M --> Q[lexical / semantic / hybrid search]
```

## Boundaries and transactions

Persistence models define database shape and relationships. Repositories own
SQL-side filtering, locking, ordering, ranking, and persistence operations, but
never commit. Typed FastAPI routes validate public input, map expected failures,
own commit/rollback, and shape public responses. Provider integrations isolate
paid/external embedding and extraction calls. Ingestion and extraction helpers
that parse, normalize, chunk, hash, or validate data remain pure where possible.
The caller that owns the SQLAlchemy session owns the transaction.

## Local V1.5 boundary

Checkpoint 98 planned, but did not implement, [Local V1.5 read-only Google
Calendar context](V1_5_CALENDAR_ROADMAP.md) and its dedicated
[threat model](V1_5_CALENDAR_THREAT_MODEL.md). The proposed increment is one
operator-authorized account, an exact calendar allowlist, manual bounded reads,
minimized versioned event snapshots, and accessible quarantined External
Context. Descriptions, locations, people, meeting links, attachments, reminders,
private contents, writes, automatic import, Agent/Automation access, generic
Google/OAuth/network authority, and export v2 remain outside the baseline.

The design preserves Local V1.4's published architecture and identities:
Alembic `0014_connector_refresh_schedules`, Tool Registry `agent-tools-v1`, and
Project export `second-brain-project-export` version `1`. No V1.5 production
capability, migration, dependency, or authority change is made by Checkpoint 98.

Checkpoint 99 is approved and complete after human review. It implements only
the Google OAuth and credential prerequisite using the system-browser installed-
app authorization-code flow with PKCE S256, a single-use ephemeral `127.0.0.1`
callback, and the
exact `openid` plus `calendar.events.readonly` scope set. Signed ID tokens are
validated against the fixed Google JWK endpoint, trusted issuer, exact client
audience, time bounds and attempt nonce; only the derived lowercase SHA-256
account fingerprint survives. Versioned refresh-token envelopes use the CP88
Windows per-user credential store with generation-fenced rotation, same-account
reauthorization and explicit two-part revocation results. Access tokens remain
memory-only. There is no migration, Calendar request, Calendar API/UI,
persistence, sync, import, scheduling, Agent/Automation access, registry/export
change, or CP100 work.
Checkpoint 100 adds four inert, provider-specific Google Calendar persistence
tables: immutable account/configuration revisions, exact configured calendar
identities, bounded sync runs, and append-only minimized event revisions. Pure
closed event-type/field catalogs and canonical original-start occurrence keys
fail closed. There is no Calendar transport, API, UI, sync executor,
reconciliation, import, scheduling, or Agent/Automation authority. Project
export remains version 1 and excludes every Calendar table.
Checkpoint 101 is approved and complete after human review. It adds the
operator-facing metadata lifecycle over that inert
foundation. A stable application account ID is the CP100 `configuration_id`;
every allowlist, Project/unassigned, credential-binding, disable, re-enable, or
revoke change appends a new immutable account revision and exact calendar
identity set. Creation and re-enable validate the exact CP99 credential
reference and same-account fingerprint without refreshing it. Explicit revoke
first fences future Calendar capability in a short database transaction, then
invokes CP99 revocation outside database locks and reports provider/local
outcomes separately. The typed loopback API and accessible Settings UI expose
safe metadata only. There is no Calendar event request, refresh, sync,
reconciliation, browsing, import, scheduling, or Agent/Automation authority.
The documentation-only Checkpoint 102 architecture gate records that CP100
intentionally has no durable sync-token, incremental-request-fingerprint, or
credential-generation fields. The human-approved V1.5 simplification therefore
removes incremental Calendar sync: each future explicit refresh is one bounded
full `events.list` sync over the fixed 30-day-past/60-day-future window. Only a
bounded loop-detected `nextPageToken` may exist ephemerally during that request;
`syncToken` and `nextSyncToken` are absent from requests, persistence, public
schemas, logs, diagnostics, and export. A second pre-implementation gate found
that Google's documented cancelled/deleted resources can contain only identity
fields and cannot satisfy CP100's complete revision shape without fabrication.
The approved second remediation therefore fixes `singleEvents=true`,
`showDeleted=false`, and repeated code-owned `eventTypes` filters for only
`default`, `birthday`, `focusTime`, `outOfOffice`, and `workingLocation`.
CP102 does not intentionally collect or persist tombstones; an unexpected
cancelled or incomplete item fails its page/run closed. CP103 may later derive
only application-owned `stale` from absence in a fully complete exact-window
run, never provider cancellation or deletion. CP102 production implementation
now adds explicit account-level manual full refresh with fixed GET-only
`events.list`, the 30-day-past/60-day-future window, minimized append-only event
revisions, short fenced page transactions, and safe per-calendar run history.
There is no incremental token state, tombstone ingestion, absence
reconciliation, event browsing/import, scheduling, Calendar write, or
Agent/Automation authority. CP103 remains not started; Alembic remains
`0015_calendar_persistence`. Both CP102 architecture remediations remain
approved and complete after human review.

The documentation-only Checkpoint 103 architecture gate found that CP102's
approved equal-content replay reuses the historical `CalendarEventRevision`.
Its original `sync_run_id` therefore remains unchanged, while the new run
stores only aggregate `items_seen`/`items_unchanged` counts. The current schema
cannot prove which unchanged occurrence identities a particular completed run
observed, so counts, timestamps, and assumptions cannot authorize negative
absence evidence. The implementation stop was correct and CP104 was not
started.

The human-approved remediation authorizes a future additive
`0016_calendar_event_observations` migration for CP103 production work only.
It will add a provider-content-free run-to-occurrence observation relation and
an explicit nullable code-owned evidence version such as
`calendar-observations-v1` on each observation-aware sync run. Historical CP102
runs remain unmarked and receive no backfill. Each accepted page must atomically
record or reuse the immutable content revision and insert exactly one
run/occurrence observation pointing to it. Terminal success becomes
reconciliation-eligible only after exact run/calendar/account-revision lineage,
distinct occurrence ownership, and observation count equal to accepted-item
accounting are verified; a versioned zero-item manifest remains explicit proof.

Provider `CalendarEventRevision` rows remain immutable provider-observation
history. CP103 will derive effective application state instead of fabricating a
new provider revision: positive eligible observation is `current`; a later
eligible complete run supplies `stale` only when its exact window covered the
prior projection and its exact observed-identity set omitted the occurrence; a
later positive observation restores `current`. Incomplete, failed, partial,
unversioned, cross-calendar, cross-configuration, cross-scope, and non-covering
runs infer nothing. Absence never produces provider `cancelled` or `deleted`.
This remediation creates no migration or production capability; CP103 remains
gated on review, commit, push, and successful exact push CI.

Checkpoint 103 production implementation is approved and complete after human
review at `ce068cd321b00a4e076b4f8363fc63d0afc56ee3`. Checkpoint 104 is approved
and complete after human review as a documentation-only omission decision:
Local V1.5
intentionally has no Calendar event import. The complete Calendar-context
surface remains CP103's scoped, read-only, application-reconciled External
Context list/detail browser. There is no Calendar import endpoint or UI action,
no Calendar-to-Source, SourceDocument, chunk, Memory, proposal, or Approval
path, and no automatic, Agent, or Automation import authority.

This omission preserves the semantic boundary between mutable temporal
provider context and durable local knowledge. A Calendar occurrence can become
locally stale after a later complete refresh, can move while retaining its
recurrence identity, and can expose only `Busy` or another fixed special label;
persisting any of those projections as a generic document would outlive later
provider state and enter existing Source/chunk search and Agent read pathways.
GitHub's CP93 import does not justify that expansion: it relies on GitHub-
specific provenance and canonical URLs, while Calendar deliberately exposes no
provider-content links. Project export remains version 1 and excludes Calendar;
provider authority remains the CP99 read-only scope and CP102 GET-only
transport. Calendar import is intentionally omitted unless a concrete future
workflow proves the need and passes a separate architecture and authority
review beyond V1.5. No speculative import schema or production scaffolding is
reserved.

Checkpoint 105 is approved and complete after human review as a documentation-
only decision retaining **manual-only Calendar refresh**. CP102's explicit bounded
account refresh remains the sole Calendar refresh trigger, and CP103 browsing
and reconciliation remain unchanged. Local V1.5 intentionally has no Calendar
schedule persistence, API, UI, automatic/background refresh, API-startup work,
or scheduler-triggered `AgentRun`.

The V1.3 Automation scheduler cannot safely represent Calendar work because its
definitions and occurrences own Agent identity, execution mode, and linked
`AgentRun` authority. The V1.4 connector scheduler has closer code-level
primitives--typed cadence calculation, unique occurrences, generation-fenced
leases, bounded `skip`/`run_once`, and an operator-started tick--but its
persistence and execution are connector-account/connector-sync owned. Reusing
those tables would confuse ownership and widen the connector tick into another
credential-backed provider executor. No existing scheduler representation can
safely persist Calendar scheduling without a separately reviewed Calendar-owned
additive model, and no such model is justified or authorized in V1.5.

Omission avoids scheduled credential-store access, revoked or reauthorization-
required token handling, configuration-revision and allowlist races, concurrent
manual/scheduled refresh arbitration, duplicate/restart recovery, DST and
missed-run policy, provider backoff, and new bounded history/notification
lifecycle. It preserves zero Calendar request when the operator does not invoke
manual refresh, no new credential authority, no import or Calendar write, and
no Agent/Automation Calendar authority. Any future Calendar scheduling is a
new capability beyond V1.5 and requires a separate human-reviewed architecture;
no speculative scaffolding is reserved.

Checkpoint 106 is approved and complete after human review. Its executable,
test-only Calendar security/evaluation release gate uses one code-owned ordered
manifest mapping exactly G01-G18 to 37 unique
deterministic pytest/UI node selectors. Its meta-tests reject missing or renamed
nodes, duplicate cross-threat reuse, skipped/xfail/conditional security tests,
and drift in the stable Alembic, Tool Registry, Project export, manual-refresh,
import-omission, or scheduling-omission boundaries. The bounded corpus uses only
synthetic OAuth, provider, hostile-content, privacy, recurrence, pagination,
retry, race, and transaction-fault evidence. It adds no production capability.

Checkpoint 107 is approved and complete after human review. Its acceptance-only
joined journey uses synthetic OAuth plus fake Calendar/credential boundaries
through the real loopback routes, schemas, repositories, SQLAlchemy/PostgreSQL
persistence, export service, and frontend components. It proves exact Project
and explicit-unassigned isolation, minimized timed/all-day/recurring/private/
special projections, immutable content revisions and per-run observation
evidence, equal replay, change, effective stale/resurrection, partial failure,
restart, configuration-revision fencing, revocation, hostile-content rendering,
and the unchanged import/scheduling/Agent/Automation/write omissions. It adds no
production code, migration, dependency, provider authority, or export/registry
version. CP108 stopped on its dependency audit; its bounded PyJWT/pypdf
security remediation is approved and complete after human review and does not
change architecture. The remediation commit is on `origin/main` and exact push
CI succeeded. CP108 release hardening is approved and complete after human
review. Local V1.5 was subsequently published as annotated tag `v1.5.0`, titled
**Second Brain Local V1.5**, from exact release commit
`9c140dd83a84072743facefb55c2f56e91691535`; tag object
`e8f281a0b805b887768e53a447fc9e3b4444e04b` peels to that commit. GitHub Release
`383369546` is neither draft nor prerelease and has zero assets. At that
publication point `v1.5.0` became current and `v1.4.0` became the preceding
recovery release; V1.5 publication changed no production authority.

Checkpoint 109 defines the documentation-only Local V1.6 architecture as a
**Unified Read-only Context Hub**. The planned local surface federates existing
audited Source/SourceDocument/SourceChunk knowledge, V1.4 GitHub External
Context, and V1.5 Calendar External Context without creating a common source of
truth or erasing family-specific trust, provenance, freshness, and state.
Every request selects one exact Project or explicit unassigned scope; null
never means all. Results use typed families, explicit local-audited versus
quarantined-external trust, family-native state, and immutable provenance that
reopens the exact authoritative record under the same scope.

The baseline uses fixed provider-family groups and no cross-provider relevance
score. Within-family lexical/browse order must be PostgreSQL-local,
deterministic, bounded, and tie-broken by immutable identity. Semantic/
embedding signals, provider freshness, trust, and application state cannot be
silently blended. Queries, filters/facets, response sizes, and request-bound
keyset cursors are bounded. Direct reads of existing PostgreSQL records require
no persistence or migration.

Hub query/detail/facet paths cannot perform provider, credential-store, model,
or embedding requests. They cannot refresh/import/write/schedule, mutate local
knowledge/workflow state, execute a Tool, or become Agent/Automation evidence
or authority. Calendar CP103 current/stale evidence and privacy minimization,
GitHub reconciliation and safe link/import separation, local ingestion
provenance, `agent-tools-v1`, and `second-brain-project-export` version `1`
remain exact. See [V1_6_CONTEXT_HUB_ROADMAP.md](V1_6_CONTEXT_HUB_ROADMAP.md)
and [V1_6_CONTEXT_HUB_THREAT_MODEL.md](V1_6_CONTEXT_HUB_THREAT_MODEL.md).
Checkpoint 109 is approved and complete after human review. Checkpoint 110 is
implemented and pending human review. Its internal `context-hub-v1` contract
requires one exact Project or explicit-unassigned scope and fixed group order
`local_source`, `github`, `google_calendar`. Local chunks order by Source
creation descending, Source UUID ascending, then chunk index and chunk UUID;
GitHub and Calendar order by application revision descending and immutable row
UUID descending. Typed reopen references revalidate complete local, GitHub, or
Calendar evidence lineage under the same scope. The service adds no route, UI,
cursor surface, persistence, migration, provider/credential/model/embedding
access, Tool, Agent, Automation, import, refresh, write, or export authority.
Checkpoint 110 is approved and complete after human review. Checkpoint 111
exposes the same foundation through loopback-only `POST /context-hub/query`,
`POST /context-hub/detail`, and `POST /context-hub/facets`. Its closed public
models use confidential authenticated version-1 cursor and reopen tokens bound
to exact scope and request semantics. Pagination applies the native CP110
keysets independently per family; facets are bounded request-time observations.
Every route starts a PostgreSQL read-only transaction and rolls it back. No
provider, credential-store, model, embedding, mutation, import, refresh,
scheduling, Tool, Agent, Automation, export, persistence, migration, index, or
schema authority is added. CP111 is approved and complete after human review.
Checkpoint 112 adds only the client-side `/context-hub` route and primary
navigation entry. It loads Projects for explicit scope selection, performs Hub
reads only after operator submission, retains one in-memory applied request for
cursor pagination, fetches exact request facets, and reopens opaque detail
inside the same route. All content is React-rendered inert text with bidi and
overflow containment; no token enters the DOM, URL, or browser storage. The UI
adds no provider link, polling, refresh, import, scheduling, write, Agent,
Automation, registry, export, persistence, migration, or backend authority.
CP112 is approved and complete after human review. Checkpoint 113 adds only the
deterministic U01-U18 evaluation boundary: an exact code-owned manifest,
bounded adversarial corpus, backend/UI evidence, provider/credential/network/
model omission scans, protected-domain snapshots, stable registry/export/schema
identity checks, and PostgreSQL event-barrier reconciliation coverage. It adds
no production capability. CP113 is approved and complete after human review.
Checkpoint 114 adds only joined acceptance evidence over the real Hub routes,
PostgreSQL domains, and frontend harness. It covers three-family pagination,
filter/facet/detail behavior, native reconciliation, restart, hostile content,
Project/unassigned isolation, accessibility, zero-call/zero-delta authority
tripwires, and export-v1 omission. It adds no production capability. CP114 is
implemented at `f21e01e`, approved and complete after human review, and its
exact push CI is green. CP115 added release evidence and documentation only and
is approved and complete. Local V1.6 was subsequently published as `v1.6.0`
from exact commit `64c8215d142ba66f7788d2a71f3debf291cd9862` via annotated
tag object `3d2bc5f774729459f89db7187f407db1b273c9dd`; GitHub Release
`387495253` was published at `2026-09-12T07:46:12Z` with zero assets. At that
historical gate V1.6 was current and V1.5 was its preceding recovery release. Sole
Alembic head `0016_calendar_event_observations`, seven-definition
`agent-tools-v1`, and `second-brain-project-export` version `1` remain exact.
Publication introduced no production authority change.

## Local V1.7 Capture & Triage boundary

Checkpoint 116 proposes the documentation-only architecture in
[V1_7_CAPTURE_TRIAGE_ROADMAP.md](V1_7_CAPTURE_TRIAGE_ROADMAP.md) and the closed
[CAP01-CAP18 threat model](V1_7_CAPTURE_TRIAGE_THREAT_MODEL.md). `CaptureItem`
is separate from Source, Memory, Notification, Agent, Automation, and Context
Hub state. It uses exact Project or explicit unassigned ownership, bounded inert
text, revision-aware triage, terminal processed state, and no delete.

Checkpoint 117 implements only that domain's persistence and internal creation
foundation at Alembic head `0017_capture_items`. PostgreSQL atomically claims a
private SHA-256 idempotency-key hash; exact replay uses a separate versioned
fingerprint of normalized content and exact Project/unassigned scope. The
generated `simple` search vector, GIN index, and scope/state/browse B-tree add
no Capture route. Capture remains absent from UI, Context Hub, Tool Registry,
Agents, Automations, search/Answers, providers, and export v1.

`id` and `created_at` are immutable, `updated_at` changes on every successful
mutation, and `processed_at` is null until it is written exactly once by
successful conversion. A processed CaptureItem's scope is then immutable. Its
unique reverse `resulting_source_id` relationship is the authoritative scope
binding for that **capture-bound Source**; existing Sources without the binding
remain legacy/unbound and retain their contracts. Every Source/document/chunk
read or downstream action must detect the binding and require the exact bound
scope. Unscoped legacy Source routes reject or omit capture-bound Sources, and
the Inbox reopens them only through the scoped Capture resolver.

Only explicit transactional conversion may cross into the existing audited
text Source/document/chunk path. It locks/revalidates the item, creates at most
one Source, records a unique restrictive Source FK, and commits provenance plus
processed state atomically; replay returns that Source. It creates no Memory or
model/provider work. Until conversion, captures are absent from search/Answers,
Context Hub, prompts/embeddings, Agents, Tools, Automations, Daily Brief,
Project Watch, and Curator. Export remains `second-brain-project-export`
version `1` and excludes captures; full PostgreSQL backups naturally contain
them and require corresponding privacy protection. CP116-CP123 and CP123-R1
are approved and complete.

Capture query resource bounds are deterministic query-shape controls rather
than a PostgreSQL wall-clock or examined-row promise: keyset only, no offset/
count/facets/semantic query, required scope/state/order and lexical indexes,
bounded cardinality, no unbounded application iteration, and documented normal-
path SQL statement ceilings of 3 create, 2 query, 2 detail, 3 edit, 4 reassign,
3 discard/restore, 10 convert/replay, and 3 scoped Source resolution.

The published release is fully verified at Alembic head `0017_capture_items`. The
ordered CAP01-CAP18 manifest retains 44 unique selectors; its PostgreSQL marker
expands to 58 executed instances. CP122 retains 11 joined/cleanup cases. CAP15
uses one custom-format restore after archive inventory and CLI target-identity
validation and proves exact pending, discarded, and processed recovery without
duplicate provenance. Browser history evidence uses BrowserRouter with jsdom's
History API; encoded-parameter evidence uses real MemoryRouter matching. This
is not equivalent to testing an installed browser engine. Final verification
passed 1,557 backend and 188 frontend tests (1,745 total), the expanded CP121
security selection passed 66, CAP manifest/meta passed 12, and CP122 acceptance
passed 11, with zero failures, setup errors, or skips and zero known npm
vulnerabilities. Release commit
`64769f6c33be85542ddb5e4a761d246bd19ebf6e` passed exact push CI run 98
(`47316960857`) and was published as `v1.7.0` at `2026-12-04T11:41:16Z`.
