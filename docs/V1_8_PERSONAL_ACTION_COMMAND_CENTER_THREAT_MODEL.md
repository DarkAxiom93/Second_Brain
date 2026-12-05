# Local V1.8 Personal Action & Command Center threat model

Status: proposed by Checkpoint 124. Requirements apply to later checkpoints;
CP124 changes no executable boundary.

## Assets, boundaries, and invariants

Assets include credentials/configuration; user/provider content; extraction
identity, evidence and proposal provenance; Capture/Source/Task scope and lineage;
database/volume; local processes/ports; manifests/logs; language preference; UI
direction and meaning; Calendar state; and existing Agent, Automation, Tool
Registry, export, review and promotion authority. Boundaries include browser/API,
API/provider, process/database, launcher/Windows, runtime files, translation/
rendering, mixed-direction content, Capture/Task/Source transactions, and
dashboard/domain composition.

Existing invariants remain: loopback single-maintainer operation; PostgreSQL-only
behavior; exact Project or explicit-unassigned scope; inert content; immutable
provenance; explicit review/promotion; bounded queries; content-free diagnostics;
no ambiguous automatic retry; immutable processed Capture-to-Source scope; and
no model-granted authority.

## Closed threat-to-control inventory

| ID | Threat | Required controls | Planned executable evidence | Checkpoints |
|---|---|---|---|---|
| V18-01 | Generic timeout reports failure while extraction continues, or substituted reconciliation identity crosses authority. | Extraction-specific bounded wait, exact read-only reconciliation, authoritative Source scope validation, explicit ambiguity, no automatic retry. | Fake provider continues beyond the browser wait; exact authorized reconciliation reaches the one run and request counter proves no second provider request. Positive cases preserve legitimate exact-scope and authorized legacy Source reconciliation. Negative cases substitute the run UUID, document ID, Source ID, operation token, provider, model, prompt version, or input identity; cross Project-to-Project, Project-to-Unassigned, and Unassigned-to-Project; and omit or alter scope for a capture-bound Source. Every denial returns no protected run projection, invokes no provider, and changes no application data. Reload and repeated-click cases remain one operation. | CP125-126, CP138 |
| V18-02 | Credential presence is presented as provider health. | Separate locally configured and time-bounded provider verified states. | Configured credential with forced provider failure projects configured-but-unverified; absent/expired verification never renders verified and exposes no credential. | CP125-126, CP138 |
| V18-03 | Provider failures leak secrets/content/payloads. | Closed safe taxonomy, allowlisted projection, content-free logs, hostile exceptions. | Inject secrets, hostile raw exceptions, provider payloads and document text; assert API, UI, logs and diagnostics contain only safe codes and allowlisted metadata. | CP125-126, CP138 |
| V18-04 | Local timeout/cancel is treated as remote termination. | Separate timeout and intentional local cancellation; authoritative reconciliation. | Timeout and user-cancel cases leave server state unknown until exact reconciliation; neither writes a false terminal cancellation nor enables automatic retry. | CP125-126, CP138 |
| V18-05 | Orphan pending run blocks forever or recovery duplicates proposals. | Exact identity/run locks, explicit bounded recovery decision, fenced atomic finalization. | Interrupt at claim/provider/finalization barriers; concurrent recovery/retry produces at most one terminal run/proposal set, while unresolved ambiguity makes no provider request. | CP125, CP138 |
| V18-06 | Duplicate launch creates competing processes. | Atomic repository lock/manifest, exact port/service identity, idempotent already-running result. | Two concurrent PowerShell 5.1 launches cross a barrier; exactly one owns each created service and the other reuses verified state or refuses without spawning duplicates. | CP127-128, CP138 |
| V18-07 | PID reuse/forged manifest kills unrelated work. | PID plus creation time, executable, ancestry/bookkeeping, nonce, repository fingerprint, ports and probes; fail closed. | Substitute a live unrelated process with the recorded PID/port and alter each ownership field; Stop refuses and the unrelated process remains running. | CP127-128, CP138 |
| V18-08 | Partial startup/shutdown destroys data or leaves services. | Recoverable bookkeeping, owned rollback, graceful bounded stop, exact-tree fallback, `docker compose stop db`, never volume deletion. | Interrupt before and during manifest publication and each startup phase; recovery stops only proved children, preserves reused services/container/volume, and an incomplete manifest grants no shutdown. | CP127-128, CP138 |
| V18-09 | Logs/shortcuts leak secrets or execute unsafe paths. | Sanitized allowlisted logs/exact retention; canonical explicit Start/Stop shortcuts; no policy bypass. | Seed hostile paths/output/secrets and foreign log files; logs contain none, retention leaves foreign files, shortcut targets validate exactly, and arguments omit execution-policy bypass. | CP127-128, CP138 |
| V18-10 | Missing/mismatched translation changes safety meaning. | Typed complete en/he resources, interpolation parity, inert interpolation, localized error/status/accessibility gates. | Catalog gate rejects missing/mismatched keys or variables; malicious translated interpolation renders literal inert text, and an omission scan rejects raw-HTML rendering mechanisms. | CP129-131, CP138 |
| V18-11 | RTL spoofing/mixed direction obscures identifiers/actions. | Intentional direction/mirroring, bidi isolation, LTR technical identifiers, hostile corpus. | Installed-browser hostile Hebrew/English/bidi-control/UUID corpus preserves action order, identifier bytes, isolation, focus and accessible names in both directions. | CP129-131, CP138 |
| V18-12 | Localization mutates content or machine identities. | Presentation-only translation; preserve stored bytes and machine/provenance values. | Switch languages, reload and submit existing flows; database/API snapshots and provider/model/registry/provenance identifiers remain byte-identical. | CP129-131, CP138 |
| V18-13 | Saved Capture opens wrong scope/item or stale response wins. | Returned UUID/scope, authoritative scoped fetch, request fencing/abort, compatible filters only. | Delay an old-scope response past a new navigation; stale response cannot replace current scoped detail, and substituted UUID/cross-scope fetch returns no projection. | CP132-133, CP138 |
| V18-14 | Capture navigation leaks through browser persistence. | Memory-only state/cursors; persist only validated `en`/`he`; no content/scope/query/identifier persistence. | Inspect storage after capture/search/navigation/reload and injected invalid preference; only a valid language code may persist and invalid/inaccessible storage falls back to English. | CP129, CP132-133, CP138 |
| V18-15 | Capture-to-Task duplicates/partially succeeds/fabricates Source/breaks provenance. | Reviewed atomic or staged workflow, unique provenance, exact locks/scope; manual Tasks need no Source. | Concurrent identical conversion with fault barriers yields at most one authorized resulting graph; partial failure preserves the approved recoverable state and manual Task creation creates no Source. | CP134-136, CP138 |
| V18-16 | Task reassignment/lifecycle race crosses scope or loses updates. | Exact scope, revision/lock, deterministic lifecycle, restricted derived reassignment, conflict refresh without replay. | Concurrent lifecycle/reassignment requests serialize; stale revision refreshes without replay, cross-scope lookup fails, and Capture-derived provenance/scope cannot be detached. | CP135-136, CP138 |
| V18-17 | Dashboard becomes global bypass or generic mutation API. | Closed personal projections, bounded family queries, scope labels, read-only composition, authoritative actions. | Cross-scope fixtures never leak; displayed actions call only existing domain APIs; protected-domain snapshots and provider/credential/scheduler/network spies prove zero mutation or side effect. | CP137-139 |
| V18-18 | Timezone/stale Calendar/pagination/unbounded aggregation misleads or exhausts. | One captured instant, DST-aware Today, fixed overdue rules, freshness labels, keysets/top-N, ceilings, partial-failure states. | DST short/long-day boundaries, Today/Overdue overlap, date-only omission, stale/unknown Calendar freshness, pagination limits and injected family failure pass; unavailable is never represented as zero or empty. | CP137-139 |

The implementation checkpoints assign stable exact executable selectors to these
assertions. CP138 rejects missing, duplicate, skipped, xfailed, non-assertive, or
conditionally omitted mappings while preserving this closed 18-threat inventory.

## Response, residual risk, and rejected authority

Detection uses typed safe states, exact run/process identities, bounded readiness
and reconciliation, translation completeness, stale-response fencing, database
uniqueness/revisions, and deterministic security manifests. Response fails closed,
retains authoritative records, stops only exact-owned processes, preserves the
volume, requires explicit retry, and never infers success/cancellation from absence.

Residual risks include the unresolved upstream incident; inability to prove
remote cancellation after local abort; unauthenticated loopback operation; OS
compromise; external backups/logs; browser/assistive-tech bidi differences;
language-dependent retrieval quality; DST/timezone misunderstanding; cross-family
read-committed drift; and stale external Calendar evidence.

Rejected: provider calls at startup, paid health polling, ambiguous automatic
retry, killing by port/PID/name, automatic install/migration, policy bypass,
stored-content translation, global Capture/Task APIs, AI-created Tasks, external
actions, dashboard generic mutation, and new Agent/Automation/Approval-execution/
Tool Registry authority.
