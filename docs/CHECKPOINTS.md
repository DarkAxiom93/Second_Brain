# Checkpoints

Checkpoint 118 implements only the Local V1.7 public Capture Inbox creation,
exact-scope query/detail, authenticated keyset pagination, pending edit and
reassignment, and revision-aware discard/restore state machine. Source
conversion and frontend work remain deferred to CP119 and CP120.

Hashes and migration heads below come from the committed linear Git and Alembic
history. A dash means Alembic had not yet been introduced.

| # | Purpose | Status | Alembic head | Commit |
|---:|---|---|---|---|
| 1 | Repository foundation | Complete | - | `72a7201` |
| 2 | Phase 1 foundation completion | Complete | - | `f963bfb` |
| 3 | FastAPI health endpoint | Complete | - | `8ec035c` |
| 4 | PostgreSQL readiness and Alembic baseline | Complete | `0001_enable_pgvector` | `c021179` |
| 5 | Project and Memory persistence | Complete | `0002_projects_memories` | `75a80cb` |
| 6 | Project API | Complete | `0002_projects_memories` | `6438055` |
| 7 | Memory creation API | Complete | `0002_projects_memories` | `99ec5b0` |
| 8 | Memory retrieval API | Complete | `0002_projects_memories` | `c2f592a` |
| 9 | Normalized Memory sources | Complete | `0003_sources` | `9f61436` |
| 10 | Source creation and Memory linking | Complete | `0003_sources` | `51083b1` |
| 11 | Repository checkpoint | Complete | `0003_sources` | `70500f5` |
| 12 | Structured Memory metadata | Complete | `0004_memory_metadata` | `25f43ce` |
| 13 | Expose structured metadata | Complete | `0004_memory_metadata` | `210d47c` |
| 14 | Structured Memory filtering | Complete | `0004_memory_metadata` | `b767a23` |
| 15 | PostgreSQL lexical search | Complete | `0005_memory_search` | `8138493` |
| 16 | Memory embedding persistence | Complete | `0006_memory_embeddings` | `87a0eb1` |
| 17 | Explicit embedding generation | Complete | `0006_memory_embeddings` | `b97ca75` |
| 18 | Semantic search | Complete | `0006_memory_embeddings` | `f0f5b9c` |
| 19 | Hybrid RRF search | Complete | `0006_memory_embeddings` | `270f129` |
| 20 | Source document persistence | Complete | `0007_source_documents` | `2292910` |
| 21 | Plain-text ingestion | Complete | `0007_source_documents` | `d911f78` |
| 22 | TXT/PDF ingestion | Complete | `0007_source_documents` | `70a6e47` |
| 23 | Reviewable proposal persistence | Complete | `0008_memory_proposals` | `e25eb4` |
| 24 | AI proposal generation | Complete | `0008_memory_proposals` | `66690b2` |
| 25 | Human proposal review | Complete | `0008_memory_proposals` | `47e905d` |
| 26 | Explicit proposal promotion | Complete | `0008_memory_proposals` | `0092ded` |
| 27 | Developer workflow and safety automation | Complete | `0008_memory_proposals` | This commit |
| 28 | Memory duplicate and similarity detection | Complete | `0008_memory_proposals` | `12d39bf` |
| 29 | Advisory Memory contradiction detection | Complete | `0008_memory_proposals` | `4a96e56` |
| 30 | Windows Full verification process reliability | Complete | `0008_memory_proposals` | `86245e2` |
| 31 | Explicit Memory superseding workflow | Complete | `0008_memory_proposals` | `af9e56f` |
| 32 | Explicit Memory expiration workflow | Complete | `0009_memory_expiration` | `7b34eb6` |
| 33 | Explicit Memory quality refinement | Complete | `0009_memory_expiration` | `fce8e7c` |
| 34 | Evidence-backed Memory answers | Complete | `0009_memory_expiration` | `d1f3006` |
| 35 | Retrieval quality evaluation harness | Complete | `0009_memory_expiration` | `e1c3f4f` |
| 36 | Explicit batch Memory embedding generation | Complete | `0009_memory_expiration` | `d976b9a` |
| 37 | Controlled batch Memory re-embedding | Complete | `0009_memory_expiration` | `8af0e6a` |
| 38 | Read-only Memory maintenance audit | Complete | `0009_memory_expiration` | `5853269` |
| 39 | Versioned Project export bundle | Complete | `0009_memory_expiration` | `9045fbf` |
| 40 | Controlled Project import and restore | Complete | `0009_memory_expiration` | `029d936` |
| 41 | Operational diagnostics and configuration validation | Complete | `0009_memory_expiration` | `1f3023e` |
| 42 | Local web UI foundation | Complete | `0009_memory_expiration` | `a78b4cb` |
| 43 | Project retrieval API and Projects UI | Complete | `0009_memory_expiration` | `f8495de` |
| 44 | Sources browser and Source creation UI | Complete | `0009_memory_expiration` | `892791f` |
| 45 | Document ingestion and document browser UI | Complete | `0009_memory_expiration` | `c0716b1` |
| 46 | Proposal generation, review, and promotion UI | Complete | `0009_memory_expiration` | `00e8420` |
| 47 | Memories browser and quality actions UI | Complete | `0009_memory_expiration` | `0fb1705` |
| 48 | Lexical, semantic, and hybrid search UI | Complete | `0009_memory_expiration` | `3c469f0` |
| 49 | Evidence-backed answers UI | Complete | `0009_memory_expiration` | `3fb5b7b` |
| 50 | Read-only operations and Settings dashboard | Complete | `0009_memory_expiration` | `c9112a5` |
| 51 | Controlled Project export and import UI | Complete | `0009_memory_expiration` | `cf7e70a` |
| 52 | Local V1 release hardening and acceptance | Complete | `0009_memory_expiration` | `a1bf40c` |
| 53 | Post-release documentation synchronization | Complete | `0009_memory_expiration` | `bcd1e21` |
| 54 | V1.1 roadmap and technical planning | Complete | `0009_memory_expiration` | `21b5dc1` |
| 55 | React Router 8 security remediation and baseline alignment | Complete | `0009_memory_expiration` | `cefdc4e` |
| 56 | Non-authoritative GitHub Actions CI | Complete | `0009_memory_expiration` | `2c4ed44` |
| 57 | Additive explained Memory search backend | Complete | `0009_memory_expiration` | `f6b9260` |
| 58 | Explained search frontend and accessibility | Complete | `0009_memory_expiration` | `ccef163` |
| 59 | Local V1.1 end-to-end acceptance | Complete | `0009_memory_expiration` | `42fdfc8` |
| 60 | Local V1.1 documentation and release hardening | Complete | `0009_memory_expiration` | `88dffa9` |
| 61 | V1.2 Agent roadmap and threat model | Complete | `0009_memory_expiration` | `850cfd0` |
| 62 | Agent Runtime persistence foundation | Complete | `0010_agent_runtime_persistence` | `3da0cdd` |
| 63 | Agent Run state machine and API | Complete | `0010_agent_runtime_persistence` | `01832a9` |
| 64 | Tool Registry and policy enforcement | Complete | `0010_agent_runtime_persistence` | `35950c6` |
| 65 | Structured planning provider | Complete | `0010_agent_runtime_persistence` | `1b32d91` |
| 66 | Bounded read-only executor | Complete | `0010_agent_runtime_persistence` | `d4a3533` |
| 67 | Idempotency, cancellation, recovery, and failure injection | Complete | `0010_agent_runtime_persistence` | `7b6c6bb` |
| 68 | Approval and proposed-action foundation | Complete | `0010_agent_runtime_persistence` | `1bc90b4` |
| 69 | Agent Runs and Approval UI | Complete | `0010_agent_runtime_persistence` | `e6324e5` |
| 70 | Read-only Research Agent | Complete | `0010_agent_runtime_persistence` | `12a70f5` |
| 71 | Advisory Memory Curator Agent | Complete | `0010_agent_runtime_persistence` | `1dd8e83` |
| 72 | Agent security and evaluation harness | Complete | `0010_agent_runtime_persistence` | `45e940e` |
| 73 | Local V1.2 end-to-end acceptance | Complete | `0010_agent_runtime_persistence` | `26c74cc` |
| 74 | Local V1.2 release hardening | Complete | `0010_agent_runtime_persistence` | `53d78f3` |
| Patch | Local V1.2.1 Agent live-provider hotfix | Complete | `0010_agent_runtime_persistence` | `a8530ad` |
| 75 | Local V1.3 Architecture, Roadmap, and Threat Model | Complete | `0010_agent_runtime_persistence` | This commit |
| 76 | Automation persistence foundation | Complete | `0011_automation_persistence` | This commit |
| 77 | Automation API and lifecycle | Complete | `0011_automation_persistence` | This commit |
| 78 | Scheduler materialization and claiming | Complete | `0011_automation_persistence` | This commit |
| 79 | Restart, recovery, idempotency, and missed-run policy | Complete | `0011_automation_persistence` | This commit |
| 80 | Automatic read-only scheduled Agent execution | Complete | `0011_automation_persistence` | This commit |
| 81 | Automations UI and local notification inbox | Complete | `0011_automation_persistence` | This commit |
| 82 | Daily Brief Agent v1 | Complete | `0011_automation_persistence` | This commit |
| 83 | Project Watch Agent v1 | Complete | `0011_automation_persistence` | This commit |
| 84 | Automation security and evaluation harness | Complete | `0011_automation_persistence` | `3318859` |
| 85 | Local V1.3 end-to-end acceptance | Complete | `0011_automation_persistence` | `8232918` |
| 86 | Local V1.3 release hardening | Complete | `0011_automation_persistence` | This commit |
| 87 | Local V1.4 scope, architecture, roadmap, and threat model | Complete | `0011_automation_persistence` | This commit |
| 88 | OS credential-store prerequisite and secret boundary | Complete | `0011_automation_persistence` | This commit |
| 89 | Inert connector persistence and closed catalog | Complete | `0012_connector_persistence` | This commit |
| 90 | Connector account lifecycle and safe UI | Complete | `0012_connector_persistence` | This commit |
| 91 | Bounded GitHub read transport and explicit manual sync | Complete | `0012_connector_persistence` | This commit |
| 92 | External context browser and reconciliation | Complete | `0012_connector_persistence` | This commit |
| 93 | Explicit single-item import into audited ingestion | Complete | `0013_external_item_imports` | This commit |
| 94 | Optional explicit connector refresh scheduling | Complete | `0014_connector_refresh_schedules` | This commit |
| 95 | Connector security and evaluation gate | Complete | `0014_connector_refresh_schedules` | This commit |
| 96 | Local V1.4 end-to-end acceptance | Complete | `0014_connector_refresh_schedules` | This commit |
| 97 | Local V1.4 release hardening | Approved and complete after human review | `0014_connector_refresh_schedules` | This commit |
| 98 | Local V1.5 Calendar architecture, roadmap, and threat model | Approved and complete after human review; documentation only | `0014_connector_refresh_schedules` | This commit |
| 99 | Google OAuth and credential prerequisite | Approved and complete after human review | `0014_connector_refresh_schedules` | `2779123` |
| 100 | Inert Google Calendar persistence and closed catalogs | Approved and complete after human review | `0015_calendar_persistence` | This commit |
| 101 | Calendar account lifecycle and safe UI | Approved and complete after human review | `0015_calendar_persistence` | `3c9bdf6` |
| 102 gate | Full-sync-only Calendar architecture remediation | Approved after human review; documentation only | `0015_calendar_persistence` | This commit |
| 102 | Bounded Calendar read transport and manual full sync | Approved and complete after human review | `0015_calendar_persistence` | This commit |
| 103 gate | Exact Calendar observation-evidence architecture remediation | Approved after human review; documentation only | `0015_calendar_persistence` | This commit |
| 103 | Calendar External Context and observation reconciliation | Approved and complete after human review | `0016_calendar_event_observations` | `ce068cd` |
| 104 | Calendar import decision | Approved and complete after human review; intentionally omitted | `0016_calendar_event_observations` | `6524bd8` |
| 105 | Calendar scheduling decision | Approved and complete after human review; manual refresh only | `0016_calendar_event_observations` | `4d8c0f5` |
| 106 | Calendar security and evaluation gate | Approved and complete after human review; G01-G18 green | `0016_calendar_event_observations` | `f5eddec` |
| 107 | Local V1.5 end-to-end acceptance | Approved and complete after human review | `0016_calendar_event_observations` | This commit |
| 108 | Local V1.5 release hardening | Approved and complete after human review; subsequently published | `0016_calendar_event_observations` | This commit |
| 109 | Local V1.6 Unified Read-only Context Hub architecture, roadmap, and threat model | Approved and complete after human review; documentation only | `0016_calendar_event_observations` | This commit |
| 110 | Federated read/query contract and backend foundation | Approved and complete after human review | `0016_calendar_event_observations` | `f5f3afa` |
| 111 | Context Hub API and typed pagination/filtering | Approved and complete after human review | `0016_calendar_event_observations` | This commit |
| 112 | Accessible Unified Context Hub frontend | Approved and complete after human review | `0016_calendar_event_observations` | `e1740a0` |
| 113 | Context Hub security and evaluation gate | Approved and complete after human review; U01-U18 green | `0016_calendar_event_observations` | This commit |
| 114 | Local V1.6 end-to-end acceptance | Approved and complete after human review; exact push CI green | `0016_calendar_event_observations` | `f21e01e` |
| 115 | Local V1.6 release hardening | Approved and complete after human review; subsequently published | `0016_calendar_event_observations` | `64c8215` |
| 116 | Local V1.7 Capture & Triage architecture and threat model | Approved and complete after human review; documentation only | `0016_calendar_event_observations` | `b436613` |
| 117 | Local V1.7 Capture persistence/domain foundation | Approved and complete | `0017_capture_items` | `87a5650` |
| 118 | Exact-scope Capture Inbox API and triage state machine | Approved and complete | `0017_capture_items` | `43ec6e9` |
| 119 | Atomic Capture-to-Source conversion and scoped resolver | Approved and complete | `0017_capture_items` | `c954868` |
| 120 | Accessible Quick Capture and Inbox frontend | Approved and complete | `0017_capture_items` | `3a84ec4` |
| 121 | CAP01-CAP18 Capture security and evaluation gate | Approved and complete; 44 unique selectors | `0017_capture_items` | `5e84b7b` |
| 122 | Joined Capture acceptance and cleanup safety | Approved and complete after CI remediation | `0017_capture_items` | `b25f8fa` |
| 123 | Local V1.7 release hardening | Approved and complete; subsequently published | `0017_capture_items` | `64769f6` |
| 124 | Local V1.8 architecture and threat model | Approved and complete after human review | `0017_capture_items` | `4b8c617` |
| 125 | Extraction backend reliability and reconciliation | Complete; exact push CI #101 succeeded | `0018_extraction_reconciliation` | `d43fcbf` |
| 126-A | Modern UI/UX redesign and product-owner visual review | Complete; approved visual implementation preserved | `0018_extraction_reconciliation` | Working tree |
| 126-B | Extraction frontend reliability and joined acceptance | Complete; joined fake-provider acceptance and final Full verification passed | `0018_extraction_reconciliation` | Working tree |
| 127 | Windows launcher implementation | Planned | `0017_capture_items` | - |
| 128 | Launcher security and installed acceptance | Planned | `0017_capture_items` | - |
| 129 | Localization foundation | Planned | `0017_capture_items` | - |
| 130 | Complete English/Hebrew translation and RTL | Planned | `0017_capture_items` | - |
| 131 | Installed-browser and Hebrew retrieval gates | Planned | `0017_capture_items` | - |
| 132 | Capture post-save usability | Planned | `0017_capture_items` | - |
| 133 | Capture usability acceptance | Planned | `0017_capture_items` | - |
| 134 | Detailed Task architecture | Planned | `0017_capture_items` | - |
| 135 | Task persistence and API | Planned | TBD by CP134 | - |
| 136 | Task frontend and Capture workflow | Planned | TBD by CP134 | - |
| 137 | Personal Command Center | Planned | TBD by CP134 | - |
| 138 | Local V1.8 security and evaluation gate | Planned | TBD by CP134 | - |
| 139 | Local V1.8 joined acceptance | Planned | TBD by CP134 | - |
| 140 | Local V1.8 release hardening | Planned | TBD by CP134 | - |

Checkpoint 97 prepared candidate `v1.4.0` / **Second Brain Local V1.4** without
creating a tag or release during the checkpoint. It is approved and complete
after human review and was subsequently published from exact release commit
`c02a8ccb4b0b93a2fb73f23c112344b69eaac39a`; its completed evidence and final
disk-stability investigation are in `checkpoint-97-report.md`.

Checkpoint 98 plans [Local V1.5 read-only Google Calendar context](V1_5_CALENDAR_ROADMAP.md)
and its [G01-G18 threat model](V1_5_CALENDAR_THREAT_MODEL.md). It adds no
Calendar/OAuth capability, migration, dependency, Tool, import, schedule, or
authority. Checkpoint 98 is approved and complete after human review.
Checkpoint 99 is approved and complete after human review. It implements the
narrow installed-app Google OAuth and credential prerequisite. Exact two-scope
PKCE authorization, validated ID-token identity, minimized OS-store envelopes, fenced refresh,
same-account reauthorization, safe status and explicit revocation are present.
Checkpoint 100 now adds only inert Calendar persistence and pure closed
catalogs. No Calendar data request, API/UI, sync executor, reconciliation,
import, scheduling, Agent/Automation authority, or registry/export-version
change is present. Checkpoint 101 is approved and complete after human review.
It adds only safe Calendar account
create/list/read/configure/disable/re-enable/revoke lifecycle API and Settings
UI over the existing revision tables. It adds no migration and performs no
Calendar data request. Checkpoint 102 production implementation is approved and
complete after human review.
Its documentation-only architecture gate removes incremental sync from V1.5:
future explicit refreshes are independent bounded full syncs, page tokens are
ephemeral, and sync tokens are never requested or persisted. No `0016`
migration is authorized. The first remediation is approved after human review.
A second documentation-only gate is approved and complete after human review:
because Google's
minimal cancellation/deletion shapes cannot satisfy CP100 without fabricated
data, CP102 will use `showDeleted=false`, request only the five approved event
types, persist no tombstone, and fail closed on any unexpected cancelled or
incomplete item. Only CP103 may later derive local `stale` from absence in a
fully complete exact-window run; absence never proves cancellation/deletion.
CP102 production implementation is approved and complete after human review.
The CP103 architecture gate then correctly stopped before changes: equal CP102
replays reuse the historical event revision and retain its original run ID, so
new successful runs have only aggregate counters and no exact durable observed
occurrence set. The documentation-only remediation authorizes a future
`0016_calendar_event_observations` migration with an exact run/occurrence/event-
revision relation and a nullable closed evidence-version manifest. Historical
runs remain unmarked and are never backfilled. Effective current/stale state
will be application-derived only from eligible complete exact-window evidence;
absence never manufactures cancellation or deletion. CP103 production
implementation remains gated on commit, push, and successful exact push CI.
The remediation is approved after human review; those lifecycle steps are now
complete. CP103 production implementation adds exact versioned observation
evidence, write-free effective current/stale reconciliation, and a scoped
read-only Calendar External Context browser at
`0016_calendar_event_observations`. The production implementation is approved
and complete after human review. Checkpoint 104 is approved and complete after
human review as a documentation-only omission decision. Local V1.5
intentionally adds no
Calendar import endpoint, UI action, Source/SourceDocument/chunk path,
Memory/proposal/Approval path, automatic import, or Agent/Automation import
authority. CP103 browsing/reconciliation remains the complete Calendar-context
surface. There is no migration, export-format change, provider write, OAuth
scope change, or production import scaffolding. Calendar import is omitted
unless a concrete future workflow proves the need and receives a separate
beyond-V1.5 architecture review. CP105 is approved and complete after human
review as a documentation-only manual-refresh decision. It adds no Calendar schedule
persistence/API/UI, automatic or API-startup refresh, Agent Automation table or
`AgentRun` use, new credential authority, migration, schema, or dependency.
CP102 manual refresh remains the sole trigger, CP103 browsing/reconciliation and
the V1.4 connector scheduler remain unchanged, and future Calendar scheduling
requires a separate reviewed capability beyond V1.5. Checkpoint 106 is approved
and complete after human review. Its deterministic executable G01-G18 Calendar
security/evaluation gate contains
37 unique mapped test nodes plus bounded synthetic adversarial corpora and
executable CP104 import/CP105 scheduling omission proofs. No production,
migration, dependency, provider, import, scheduling, Agent, Automation, or
Calendar-write authority changes. The gate is green. CP107 is approved and
complete after human review. Its joined fake-boundary acceptance proves exact
authorization, Project/unassigned configuration and isolation, manual refresh,
versioned observation evidence, browse/reconcile, replay/change/stale/recovery,
revocation, privacy minimization, and UI/omission boundaries. CP108 started and
stopped at its clean-install dependency audit. Its bounded PyJWT/pypdf security
remediation is approved and complete after human review, committed on
`origin/main`, and its exact push CI succeeded. CP108 release hardening is
approved and complete after human review. Local V1.5 was subsequently published
as annotated tag `v1.5.0`, titled **Second Brain Local V1.5**, from exact release
commit `9c140dd83a84072743facefb55c2f56e91691535`; annotated tag object
`e8f281a0b805b887768e53a447fc9e3b4444e04b` peels to that commit. GitHub Release
`383369546` is neither draft nor prerelease, has zero assets, and is available at
<https://github.com/DarkAxiom93/Second_Brain/releases/tag/v1.5.0>. CP99-CP108 are
approved and complete. At that publication point `v1.5.0` became current and
`v1.4.0` became the preceding recovery release; V1.5 publication changed no
production authority.

Checkpoint 109 proposes [Local V1.6 Unified Read-only Context Hub](V1_6_CONTEXT_HUB_ROADMAP.md)
and its closed [U01-U18 threat model](V1_6_CONTEXT_HUB_THREAT_MODEL.md). It
defines exact Project or explicit-unassigned federation across existing local
Sources, GitHub External Context, and Calendar External Context using typed
family groups, immutable native provenance, explicit trust/state, deterministic
bounded filters/facets/keyset pagination, and PostgreSQL-only reads. It adds no
production/test code, persistence, migration, provider access, refresh, import,
write, scheduling, Agent/Automation authority, registry, or export change.
Checkpoint 109 is approved and complete after human review. The Local V1.6
architecture and roadmap are approved. Checkpoint 110 implements the internal
closed contract, database-only adapters, fixed grouping, and exact scoped
reopen references. It is approved and complete after human review. Checkpoint
111 exposes exactly three loopback-only typed POST routes for grouped query,
exact detail, and closed facets. Confidential authenticated version-1 tokens
bind pagination to the canonical request and reopen to exact scope/family/
provenance; native keysets preserve family order without offsets. All routes
use explicit PostgreSQL read-only transactions. CP111 is approved and complete
after human review. CP112 implements the accessible single-route `/context-hub`
frontend with explicit scope submission, fixed family disclosure, exact facets,
request-bound pagination, and in-page opaque reopen. CP112 is approved and
complete after human review. CP113 adds an ordered code-owned U01-U18 manifest,
bounded hostile corpus, deterministic backend/UI evidence, identity/authority/
export scans, protected-domain snapshots, and a PostgreSQL event-barrier
interleaving. CP113 is approved and complete after human review. CP114 adds the
joined real-route/PostgreSQL/frontend acceptance for pagination, filters,
facets, immutable detail, native reconciliation, restart, hostile content,
three-scope isolation, accessibility, authority omissions, protected-domain
zero delta, and export-v1 compatibility. CP114 is approved and complete at
`f21e01e`, and its exact push CI is green. CP115 documentation-and-evidence-only
release hardening is approved and complete. Local V1.6 was subsequently
published as `v1.6.0`, titled **Second Brain Local V1.6**, from exact commit
`64c8215d142ba66f7788d2a71f3debf291cd9862`; annotated tag object
`3d2bc5f774729459f89db7187f407db1b273c9dd` peels to that commit. GitHub Release
`387495253` was published at `2026-09-12T07:46:12Z`, is neither draft nor
prerelease, has zero assets, and is available at
<https://github.com/DarkAxiom93/Second_Brain/releases/tag/v1.6.0>. CP109-CP115
are complete. At that historical gate V1.6 was current and V1.5 was its
preceding recovery release; publication introduced no production authority
change.

Checkpoint 116 proposes the documentation-only Local V1.7 Capture & Triage
Inbox architecture in [V1_7_CAPTURE_TRIAGE_ROADMAP.md](V1_7_CAPTURE_TRIAGE_ROADMAP.md)
and its closed [CAP01-CAP18 threat model](V1_7_CAPTURE_TRIAGE_THREAT_MODEL.md).
The independently reviewed sequence is CP116 architecture/threat model, CP117
persistence/domain, CP118 scoped Inbox API/state machine, CP119 atomic Source
conversion, CP120 frontend, CP121 security gate, CP122 joined acceptance, and
CP123 release hardening. Publication was a separate later gate. CP116 began no
implementation. CP117 adds only `0017_capture_items` plus internal validated
idempotent creation and focused tests. CP118-CP123 were subsequently
implemented. CP122's initial commit `8e8eae8` produced failed CI run 95;
remediation commit `b25f8fa` passed exact push CI run 96. CP123-R1 commit
`d831f7b` resolved the dependency-security blocker and passed exact push CI run
97. CP123 and CP123-R1 are approved and complete. CP123 commit
`64769f6c33be85542ddb5e4a761d246bd19ebf6e` passed exact push CI run 98
(`47316960857`). Local V1.7 was then published as `v1.7.0` through annotated
tag object `efe82e9293be6da425bacadd79fba2181e2492ca`; GitHub Release `469082631`
was published at `2026-12-04T11:41:16Z`, is latest, neither draft nor
prerelease, and has zero assets. V1.7 is current and V1.6 is the preceding
recovery release.

## Standard lifecycle

1. Confirm a clean repository.
2. Start a new Codex conversation with the handoff and checkpoint request.
3. Implement one checkpoint.
4. Run complete verification.
5. Produce the checkpoint report.
6. Obtain human review.
7. Commit only after approval.
8. Push.
9. Confirm the repository is clean and matches the remote.
10. Begin the next checkpoint.
