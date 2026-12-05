# Local V1.7 known limitations

Local V1.1 is published as `v1.1.0` from
`88dffa90ff04cde4c57dcacbe2764b8a31b0c9ce`. Checkpoint 61 is complete at
`850cfd0a749b5de072b910203ba9906ab5270b40`. Checkpoint 62 is complete at
`3da0cdd875dc8af7a60fd8af5b6f9878be5a769a`; Checkpoint 63 is complete at
`01832a94ae6f80bdacd0cd9301af3f294302e3e8`. Checkpoint 64 is complete at
`35950c60fd842a4ad022f130a3074ce8d21d9bbc`, Checkpoint 65 is complete at
`1b32d91e62feb10efd5c2f2c241ee43b75b5b5e2`, and Checkpoint 66 is complete at
`d4a3533282a8ed616fa0910fcea99b07b0f1b878`. Checkpoint 67 is complete at
`7b6c6bb8c4c67f9e8a5a34c363331bc94dbb094e`; Checkpoint 68 is complete at
`1bc90b4339bd5466fda10e5d04711e3f025a0e01`. Approval remains proposal-only: it cannot execute or
mutate a target. Checkpoint 69 completed the manual Agent Runs and Approval
review UI at `e6324e52292e108d84666f88aeccf434c92ab39c`; Checkpoint 70 completed
the fixed read-only Research Agent at
`12a70f5e367db76cb4f0e05fb350acabc0230c3c`; Checkpoint 71 completed the fixed
advisory Memory Curator Agent at
`1dd8e83804c724e6790a704faa5ee13aad9dd3fe`. Checkpoint 72 completed the Agent
security/evaluation release gate at
`45e940ec89b6cf3783ab2dc7cdfa837b6cbc3597`. Checkpoint 73 local acceptance is
complete at `26c74cced438fd850907d593db5090719f6e861a`. Checkpoint 74 release
hardening is complete at `53d78f30c7e9ff4020179c57e286ad24980df6af`
after human approval and successful push CI run `32474664878` with zero
artifacts. V1.2.1 is the historical published patch release from
`04e9db33dc0de7529b1599871c58cace6ed9f9e2`; V1.2.0 remains intact as the
preceding release from `67e790f2f2c34b346773cddba385fa3f2db04a26`. The
live-provider and Agent reliability hardening is documented in
[V1_2_1_HOTFIX_REPORT.md](V1_2_1_HOTFIX_REPORT.md). Checkpoints 75-85 completed
the approved V1.3 Automation architecture, implementation, security gates, and
acceptance. Checkpoint 86 release hardening is approved and complete after
human review; V1.3 is published as `v1.3.0`. Checkpoints 87-96 completed the
approved V1.4 connector architecture, implementation, security gate, and joined
acceptance. Checkpoint 97 release hardening is approved and complete after human
review. Checkpoints 98-108 completed the approved Local V1.5 read-only Calendar
architecture, implementation, omission decisions, security gate, acceptance,
dependency remediation, and release hardening. Local V1.5 is published as
`v1.5.0`, titled **Second Brain Local V1.5**, from exact release commit
`9c140dd83a84072743facefb55c2f56e91691535`; annotated tag object
`e8f281a0b805b887768e53a447fc9e3b4444e04b` peels to that commit. It is a
historical published release. Checkpoints 109-115 completed the approved Local
V1.6 Context Hub architecture, implementation, U01-U18 security gate, joined
acceptance, and release hardening. Local V1.6 is published as `v1.6.0`, titled
**Second Brain Local V1.6**, from exact release commit
`64c8215d142ba66f7788d2a71f3debf291cd9862`; annotated tag object
`3d2bc5f774729459f89db7187f407db1b273c9dd` peels to that commit. GitHub Release
`387495253` was published at `2026-09-12T07:46:12Z`, is neither draft nor
prerelease, and has zero assets. V1.6 was current at that historical gate.
Checkpoints 116-123 and CP123-R1 then completed Local V1.7 Capture & Triage
Inbox. Local V1.7 is published as `v1.7.0` from exact release commit
`64769f6c33be85542ddb5e4a761d246bd19ebf6e`; it is current, and `v1.6.0` is
its preceding recovery release. CP124 plans V1.8 architecture only; no post-V1.7
executable capability has started.

- There is no authentication, authorization, role model, or multi-user
  isolation. Run the app only on loopback for one trusted local maintainer.
- Cloud deployment, synchronization, remote access, and multi-device state are
  unavailable.
- The Agent Run API supports manual create/read/list/cancel and strict frozen
  planning. A private seven-definition `agent-tools-v1` registry and pure policy
  resolver and bounded five-Tool read executor exist. Execution has at most one
  global classified safe-read retry and explicit synchronous recovery. The
  explicit-refresh Agent UI, fixed read-only Research Agent, and fixed advisory
  Memory Curator Agent exist. The Curator can create only immutable
  `memory.update` Approval Requests; there is no Approval execution.
- Automations run only through an explicit operator-started scheduler command;
  there is no continuously embedded API worker. Scheduling is limited to typed
  one-time/daily/weekly definitions and the fixed Daily Brief v1 and Project
  Watch v1 Agents. `create_only` is default and `automatic_read_only` is opt-in.
- Research and Memory Curator remain unschedulable. There are no arbitrary Agent
  prompts or Tools, external/network research, direct Agent connector access,
  automatic reviewed-knowledge writes, proposal execution, or automatic
  Approval.
- The only connector is GitHub, limited to explicitly selected repositories and
  fixed GET-only repository metadata, issue, and pull-request reads. Source
  code, diffs, Actions, repository discovery, comments, organizations/members/
  email, packages, administration, webhooks, and every external write remain
  unavailable.
- Connector snapshots are quarantined and may contain sensitive private
  repository content. Import is explicit, current-revision, and one item at a
  time; there is no bulk or automatic import and no automatic Memory/proposal
  creation. Scheduled refresh is optional, disabled by default, and runs only
  through the explicit operator scheduler command.
- GitHub's bounded API cannot prove that a fine-grained PAT lacks additional
  provider-side repository or permission grants. Operators must select only the
  needed repositories and read permissions, set expiry, and explicitly replace
  or revoke credentials. There is no automatic token refresh.
- Google Calendar support is read-only and manually refreshed. Authorization
  requests exactly `openid` and
  `https://www.googleapis.com/auth/calendar.events.readonly`; exact calendar
  IDs must be entered by the operator. Stored/displayed events are minimized,
  private and special events use fixed labels, and attendee, organizer,
  description, location, conference, attachment, reminder, extended-property,
  and provider-link fields are excluded.
- Calendar has no import, scheduling, background refresh, sync-token workflow,
  write operation, or Agent/Automation authority. Revocation or a
  reauthorization-required state blocks refresh while preserving minimized
  historical local evidence. Database/machine backups may still contain that
  sensitive minimized history and must be protected.
- Context Hub is a bounded local read surface only. It requires one exact
  Project or explicit unassigned scope, preserves fixed family grouping and
  native provenance/state, and grants no provider, credential, model,
  embedding, import, refresh, write, scheduling, Tool, Agent, or Automation
  authority. Read-committed changes between pages remain possible; start a
  fresh walk when a durable snapshot is required.
- Capture Inbox has one exact Project or explicit-unassigned scope and no global
  view. Pending Captures are unavailable to retrieval, Context Hub, providers,
  Agents, Tools and Automations; processed Captures bind immutably to one audited
  Source in frozen scope. Quick Capture currently closes after save and lacks the
  planned scoped post-save actions.
- Proposal generation currently uses the generic five-second frontend timeout
  although extraction defaults to 60 seconds and supports up to 300. Credential
  presence proves configuration, not live readiness. Client abandonment or
  process interruption can leave an identity pending. CP125 adds exact,
  content-free reconciliation but deliberately retains pending when no
  authoritative terminal outcome can be proven. A local timeout is not provider
  cancellation; there is no time-based failure, automatic retry, or recovery
  worker.
- There is no one-click owned Windows launcher, stop script, or explicit shortcut
  installer. English is the only complete UI language; Hebrew localization,
  intentional RTL, installed-browser bidi acceptance, and a separate Hebrew
  retrieval baseline are unavailable.
- There is no first-class Task domain or Personal Command Center. The V1.8 plan
  grants no AI task creation, global personal-scope API, or Agent/Automation authority.
- Notifications are a local content-free inbox only. There is no webhook,
  email, push, OS notification, or other external delivery.
- Automation, occurrence, Run, and notification history has no automatic
  deletion. Scheduler recovery has no replay-all behavior.
- Maintenance and diagnostics are read-only. There is no automatic
  maintenance, repair, expiration processing, or re-embedding.
- Version 1 `.sbexport` bundles are private but not encrypted. Protect them as
  sensitive data. Connector accounts, snapshots, runtime/provenance, schedules,
  occurrences, notifications, and credential references are excluded; OS
  credentials are also outside PostgreSQL backup/export.
- Import has no merge, overwrite, remap, repair, or partial-import behavior.
- Answers are stateless. Questions, answers, citations, and conversation history
  are not persisted.
- Live provider-dependent success smoke is unavailable without credentials.
  Automated tests use deterministic fake providers for proposal generation,
  semantic/hybrid search, embeddings, and evidence-backed answer success.
- The `v1.0.0` release lockfile retains the historical high-severity React
  Router RSC action advisory GHSA-qwww-vcr4-c8h2. Published V1.1
  uses `react-router` 8.3.0 and `npm audit` reports zero vulnerabilities.
- Explained search provides deterministic ordering aids, not confidence,
  probability, certainty, model reasoning, or a relevance guarantee. Live
  semantic and hybrid success remains unavailable without provider credentials;
  deterministic fake-provider tests cover those paths.
- The Chrome extension acceptance environment cannot upload local files unless
  its optional “Allow access to file URLs” permission is enabled. The same
  bundle was exported and conflict-validated through the Vite-origin operations
  service, while deterministic UI tests cover file selection, validation,
  conflict rendering, plan invalidation, confirmation, and successful execution.
