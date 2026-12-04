# Second Brain Local V1.7 release notes

Tag: `v1.7.0`

Status: **Published current release.** GitHub Release `469082631` was published
at `2026-12-04T11:41:16Z` from exact release commit
`64769f6c33be85542ddb5e4a761d246bd19ebf6e` through annotated tag object
`efe82e9293be6da425bacadd79fba2181e2492ca`. It is latest, neither draft nor
prerelease, has zero uploaded assets, and is available at
<https://github.com/DarkAxiom93/Second_Brain/releases/tag/v1.7.0>. Local V1.6
`v1.6.0` is the preceding recovery release.

## Capture and triage

Local V1.7 adds a durable, loopback-only Capture & Triage Inbox. Persistent
`+ Capture` and application-local `Ctrl+Shift+C` open a focus-trapped Quick
Capture dialog whose visible default is explicit Unassigned. Operators may
instead choose one exact Project. `/inbox` browses one exact scope and state,
with submitted PostgreSQL lexical search, bounded keyset pagination, detail,
revision-aware edit/reassign/discard/restore, explicit conversion, and scoped
Source reopening.

Capture text is inert unreviewed input. It is excluded from Memory search,
Answers, Context Hub, prompts, embeddings, providers, Agents, the seven Tool
definitions, Automations, Daily Brief, Project Watch, Curator, and automatic
knowledge creation. Explicit conversion atomically creates one audited text
Source/document/chunk graph and freezes exact scope/provenance. Creating
reviewed knowledge still requires the existing proposal, approval, and
promotion workflow.

## Security and compatibility

The sole Alembic head is `0017_capture_items`. The closed CAP01-CAP18 manifest
maps 44 unique executable selectors; its original security execution expanded
to 58 PostgreSQL instances. The final expanded CP121 security selection passed
66 tests, while the unchanged manifest/meta selection passed 12 tests.
Joined CP122 acceptance covers three scopes, lifecycle, conflicts, replay,
conversion, restart, reviewed continuation, and ten cleanup-safety cases.
Protected CAP15 recovery compares all persisted public fields for synthetic
pending, discarded, and processed rows and retains one exact processed
Source/document/chunk graph without duplication.

CP123-R1 updates the direct runtime dependency `react-router` from 8.3.0 to
8.5.1 and development-only `eslint` from 10.8.0 to 10.15.0 and
`typescript-eslint` from 8.65.0 to 8.73.0. The resolved graph includes
`cross-spawn` 7.1.2, `minimatch` 11.0.10, `@eslint/config-array` 0.23.7, the
`@typescript-eslint` 8.73.0 family, and `@remix-run/route-pattern` 0.22.1. A
fresh locked install reports zero known npm vulnerabilities. Production
application source is unchanged by CP123-R1.

Seven Router regressions cover BrowserRouter back/forward restoration, stale
scope exclusion, resolver-only reopening, canonical percent-decoded UUIDs,
malformed encoding, encoded separators, double encoding, malformed IDs, and
authoritative 404 handling for a substituted UUID. Browser history evidence
uses jsdom and encoded routes use MemoryRouter; neither substitutes for an
installed Chrome, Firefox, or Safari engine test.

## Upgrade, backup, and recovery

Use Python 3.12, Node.js 22.22 or newer, npm 10 or newer, Docker Compose v2,
and the locked setup in `LOCAL_V1_RUNBOOK.md`. Start PostgreSQL, verify parsed
and live development/test identities, upgrade normally to
`0017_capture_items`, and require `alembic check` to report no operations.
Never downgrade the development database.

Project export remains `second-brain-project-export` version 1. Capture rows
and Capture-to-Source bindings are deliberately excluded from Project export
and import. Full PostgreSQL custom-format backup includes Capture persistence
and must be protected as sensitive data. Validate `pg_restore --list` and the
actual CLI target identity immediately before any separately authorized
restore. There is no partial Capture recovery or purge.

Published V1.6 `v1.6.0` is the preceding application recovery release. Use it
only from a separate checkout with a compatible verified backup and an
identity-checked independent target. Do not run V1.6 against, downgrade, or
restore over the V1.7 development database.

## Stable identities and omissions

- Tool Registry: `agent-tools-v1`, exactly seven definitions.
- Project export: `second-brain-project-export`, version 1.
- Google OAuth scopes: `openid` and
  `https://www.googleapis.com/auth/calendar.events.readonly`.
- Legacy/unbound Source behavior remains unchanged; capture-bound Sources
  require the frozen exact scope through every guarded path.
- No file/image/screenshot/OCR/voice/URL capture, browser extension, global
  hotkey, clipboard monitoring, AI classification, tasks/reminders,
  email/Drive capture, background work, external write, remote/mobile/cloud
  access, or public Capture delete/purge exists.

## Release-gate history

CP122 commit `8e8eae82302747346cd28eb718c33679fe943e11` produced failed push
CI run 95 (`40130826957`). Separate remediation commit
`b25f8faa531449c4d4ea80f10335f830e395d181` passed exact push CI run 96
(`41237227148`). CP123-R1 commit
`d831f7b8a1c1873eca7a3ea51a29c2840920696e` passed exact push CI run 97
(`46971789756`). At that historical gate these facts did not publish V1.7.

CP123 release-hardening commit
`64769f6c33be85542ddb5e4a761d246bd19ebf6e` passed exact push CI run 98
(`47316960857`). CP116-CP123 and CP123-R1 are approved and complete. Final Full
verification passed 1,557 backend and 188 frontend tests (1,745 total), with
zero failures, setup errors, or skips; CP122 acceptance passed 11 tests, and
the backend total includes 12 additional cleanup/isolation regression cases
relative to the 1,545-test baseline. The last npm audit reported zero known
vulnerabilities. V1.7 was subsequently published with the metadata above.
