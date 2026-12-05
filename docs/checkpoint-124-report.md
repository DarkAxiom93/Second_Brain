# Checkpoint 124 report - Local V1.8 architecture and threat model

## Scope and baseline

CP124 is documentation-only. Baseline was clean `main` at
`136a1c9a2a39c23cf357c633c9c8b1bdb3652c5a`; Local V1.7 is published as
`v1.7.0`, Local V1.6 is the preceding recovery release, and exact push CI run 99
(`47360702142`) succeeded. CP116-CP123 were closed. No application, test, script,
dependency, schema, migration, database, provider, tag, release, staging, commit,
push, or PR action occurred.

Sources were `AGENTS.md`, the CP124 brief and preparation conclusions, required
architecture/roadmap/checkpoint/verification/safety/API documents, ADRs 0001-
0005, accepted V1.7 precedents, and read-only inspection of extraction,
configuration, Capture/frontend/API, and PowerShell contracts.

## Architecture decisions

- One V1.8 release has Phase A reliability/localization/usability and Phase B
  Tasks/Command Center, with independent CP125-CP140 gates.
- Extraction gets a wait aligned with backend `(0, 300]` configuration, closed
  safe errors, exact read-only reconciliation, distinct local timeout/cancel,
  and no automatic retry after ambiguity.
- `locally_configured` and `provider_verified` are distinct. Diagnostics/logs
  remain content-free while identity, concurrency, evidence, provenance, review
  and promotion guarantees remain intact.
- Windows launch uses explicit PowerShell 5.1-compatible start, stop and shortcut
  scripts; atomic ownership manifest/lock; repository, process-tree, PID-reuse,
  port/service validation; bounded rollback/stop; database preservation;
  readiness-gated browser open; and sanitized exact-owned logs.
- `i18next` plus `react-i18next` is preferred subject to CP129 compatibility and
  security review. The catalog is en/he; presentation is localized while
  identifiers and stored content remain byte-preserved and bidi-isolated.
- Capture post-save actions use returned UUID/exact scope, memory-only navigation,
  filter reconciliation, stale-response fencing, focus and announcements.
- Manual Tasks need no fake Source. Capture-derived Tasks preserve immutable
  processed Capture-to-Source scope. CP134 must select atomic Source-backed or
  explicit staged conversion after analyzing transactions, duplicates, failure,
  scope, reassignment and provenance.
- Command Center begins as bounded deterministic read-only composition, owns no
  generic mutation/global bypass, and reuses authoritative domain actions.

## Rejected alternatives

Rejected: credential presence as health; generic five-second extraction wait;
ambiguous automatic retry; provider/model changes or paid calls; killing by
PID/name/port; automatic Docker startup/install/migration/scheduler; arbitrary
redirected output as safe logs; execution-policy bypass; translating stored
content/machine identities; global Capture/Task APIs; fake Sources for manual
Tasks; AI-created Tasks; dashboard generic mutations; and new authority.

## Unresolved decisions

- Server cancellation feasibility and safe terminal handling of orphan pending
  extraction runs are CP125 decisions. Current pending identities have no lease,
  status, cancellation, or recovery operation.
- Launcher file names, manifest version, readiness bounds and retention counts
  are CP127 constants within the approved constraints.
- Localization dependency versions/persistence require CP129 review; Hebrew/
  mixed retrieval thresholds must be fixed before CP131 and cannot tune algorithms.
- Task schema/lifecycle, due/date-only semantics, conversion choice, export and
  Capture-derived reassignment are reserved for CP134.
- Command Center family ceilings and consistency strategy are CP137 constants;
  cross-family read-committed drift must remain explicit.

## Final read-only review findings and remediation

The first final read-only review returned `FAIL` with six findings. CP124 remains
documentation-only and preserves the same seven-path scope.

1. **Extraction reconciliation authority:** the run UUID is now bound to document,
   Source, exact Project/explicit-unassigned scope, provider, model, prompt version
   and input hash; every read reuses the Source scope guard. The contract covers
   legacy/capture-bound Sources, substitution/cross-scope denial, timeout before a
   run UUID, already-in-progress extraction, and historical error preservation.
2. **Command Center time and freshness:** Today is a DST-aware half-open local-day
   interval from one captured instant; instant Today/Overdue overlap is explicit;
   date-only overdue is withheld pending CP134. Calendar as-of, refresh, unknown
   freshness and unavailable/empty/degraded states are required. Composition has
   an explicit zero-side-effect boundary.
3. **Verification roadmap:** CP125-CP140 each have dedicated planned verification.
   Implementation verification, approval, commit, exact push CI and publication
   are distinct, and this architecture grants no destructive-test authority.
4. **Concrete threat evidence:** V18-01-V18-18 each have observable executable
   assertions and negative cases; stable selectors are assigned later rather than
   invented in CP124.
5. **Localization safety:** raw HTML rendering, `dangerouslySetInnerHTML` and
   equivalents are prohibited; interpolation is inert; preference is validated
   on read/write with safe English fallback and no additional persisted state.
6. **Launcher ownership precision:** current-owned, persisted-owned, reused-non-
   owned and unrelated services are distinct; locking precedes inspection;
   parsed/live `second_brain`, atomic manifest/interruption bookkeeping,
   independent later Stop verification, reused-service preservation and explicit
   Start/Stop shortcuts are required.

Further clarification preserves the unresolved upstream cause, forbids treating
diagnostics as a fix, and corrects CP140 so exact push CI follows its commit.

The first approved-commit gate then identified one remaining evidence-specific
blocker: CP125 and CP138 did not enumerate extraction reconciliation identifier
substitution and cross-scope denial. The final correction adds explicit positive
exact-scope and authorized legacy Source cases plus negative run UUID, document,
Source, operation-token, scope, provider, model, prompt-version and input-identity
substitution. It covers Project-to-Project, Project-to-Unassigned,
Unassigned-to-Project, and omitted/incorrect capture-bound scope. Every denial
must expose no protected run projection, invoke no provider, and change no
application data. No future selector name or executed result is claimed.

## Threat mapping and checkpoint roadmap

V18-01-V18-18 map provider ambiguity/privacy, launcher ownership/data safety,
localization/bidi integrity, Capture scope/fencing, Task transactions/provenance,
and dashboard scope/time/bounds to CP125-CP139. CP140 is hardening only. The
roadmap states scope, dependencies, acceptance, planned verification and
exclusions for every CP. Each threat now has observable negative cases and
planned executable evidence; exact selectors remain deferred to implementation.

## Conflict resolution and historical evidence

`KNOWN_LIMITATIONS.md` incorrectly called V1.6 current. It now calls V1.7 current
and V1.6 the preceding recovery release while retaining historical V1.2.1, V1.5
and V1.6 evidence. The safer existing extraction behavior is preserved: pending
identity remains blocked rather than guessed failed or automatically retried.

## Verification

Full was intentionally not run: CP124 changes documentation only and no
destructive test authorization is active. No database test, provider call,
installation, migration, staging, commit, push or publication occurred.

Fresh remediation verification records mechanical evidence separately from
semantic review; link or keyword presence alone is not semantic proof.

- Relative Markdown links: passed across 145 Markdown files
- Exact changed-path scope: passed with the seven authorized documentation paths;
  index empty
- CP125-CP140 structure and closed V18-01-V18-18 inventory: passed
- Required remediation contract assertions: present; manually reviewed against
  the six findings and original CP124 requirements
- Conflict-marker and trailing-whitespace scans: passed
- `git diff --check`: passed (only expected LF-to-CRLF working-copy notices for
  existing tracked documentation)

## Exact changed paths

- `docs/ARCHITECTURE.md`
- `docs/ROADMAP.md`
- `docs/CHECKPOINTS.md`
- `docs/KNOWN_LIMITATIONS.md`
- `docs/V1_8_PERSONAL_ACTION_COMMAND_CENTER_ROADMAP.md`
- `docs/V1_8_PERSONAL_ACTION_COMMAND_CENTER_THREAT_MODEL.md`
- `docs/checkpoint-124-report.md`
