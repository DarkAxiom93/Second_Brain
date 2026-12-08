import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import {
  ExtractionRequestError, extractionWaitMs, generateMemoryProposals,
  getExtractionConfiguration, isProjectId, reconcileMemoryProposalOperation,
  type ExtractionConfiguration, type ExtractionReconciliation, type ExtractionScope,
  type SourceDocumentRead,
} from "./api/client";

const STORAGE_PREFIX = "second-brain:extraction:v1:";
const RECOVERY_MAX_AGE_MS = 10 * 60_000;
const RECOVERY_RECORD_LIMIT = 20;
const RECOVERY_RECORD_MAX_CHARS = 2_048;
const POLL_INTERVAL_MS = 1_000;
const POLL_LIMIT = 5;
type Phase = "loading" | "ready" | "submitting" | "stopped" | "checking" | "pending" | "completed" | "failed" | "unavailable";
type Recovery = {
  version: 1; sourceId: string; documentId: string | null; operationId: string; scope: ExtractionScope;
  provider: string; model: string; promptVersion: string; expiresAt: number;
  identity?: { run_id: string; document_id: string; provider: string; model: string; prompt_version: string; input_hash: string };
};

function scopeFromLocation(search: string): ExtractionScope | null {
  const query = new URLSearchParams(search); const kind = query.get("scope");
  if (kind === "unassigned") return { kind: "unassigned" };
  const projectId = query.get("project_id");
  if (kind === "project") return projectId && isProjectId(projectId) ? { kind: "project", projectId } : null;
  return kind === null || kind === "legacy" ? { kind: "legacy" } : null;
}
function sameScope(left: ExtractionScope, right: ExtractionScope): boolean {
  return left.kind === right.kind && (left.kind !== "project" || (right.kind === "project" && left.projectId === right.projectId));
}
function projectForScope(scope: ExtractionScope): string | null | undefined { return scope.kind === "legacy" ? undefined : scope.kind === "project" ? scope.projectId : null; }
function validRecovery(value: unknown, sourceId: string, documentId: string | null, scope: ExtractionScope, config: ExtractionConfiguration): value is Recovery {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const r = value as Recovery; const keys = Object.keys(r).sort().join();
  if (!["documentId,expiresAt,model,operationId,promptVersion,provider,scope,sourceId,version", "documentId,expiresAt,identity,model,operationId,promptVersion,provider,scope,sourceId,version"].includes(keys)) return false;
  if (r.version !== 1 || r.sourceId !== sourceId || (r.documentId !== null && !isProjectId(r.documentId)) || (documentId !== null && r.documentId !== documentId) || !isProjectId(r.operationId) || !r.scope || !sameScope(r.scope, scope) || r.provider !== config.provider || r.model !== config.model || r.promptVersion !== config.prompt_version || !Number.isFinite(r.expiresAt) || r.expiresAt <= Date.now() || r.expiresAt > Date.now() + RECOVERY_MAX_AGE_MS) return false;
  if (!r.identity) return true;
  return Object.keys(r.identity).sort().join() === "document_id,input_hash,model,prompt_version,provider,run_id" && isProjectId(r.identity.run_id) && isProjectId(r.identity.document_id) && (r.documentId === null || r.identity.document_id === r.documentId) && r.identity.provider === config.provider && r.identity.model === config.model && r.identity.prompt_version === config.prompt_version && /^[0-9a-f]{64}$/.test(r.identity.input_hash);
}
function scopeKey(scope: ExtractionScope): string { return scope.kind === "project" ? `project:${scope.projectId}` : scope.kind; }
function storageKey(sourceId: string, scope: ExtractionScope): string { return `${STORAGE_PREFIX}${sourceId}:${scopeKey(scope)}`; }
function readRecovery(sourceId: string, documentId: string | null, scope: ExtractionScope, config: ExtractionConfiguration): Recovery | null {
  const key = storageKey(sourceId, scope);
  try { const raw = sessionStorage.getItem(key); if (!raw) return null; if (raw.length > RECOVERY_RECORD_MAX_CHARS) { sessionStorage.removeItem(key); return null; } const value: unknown = JSON.parse(raw); if (validRecovery(value, sourceId, documentId, scope, config)) return value; sessionStorage.removeItem(key); } catch { try { sessionStorage.removeItem(key); } catch { /* inaccessible storage */ } }
  return null;
}
function writeRecovery(value: Recovery): boolean {
  try {
    const target = storageKey(value.sourceId, value.scope); const keys = Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.key(index)).filter((key): key is string => Boolean(key?.startsWith(STORAGE_PREFIX))); let active = 0;
    for (const key of keys) { const raw = sessionStorage.getItem(key); try { const parsed = raw && raw.length <= RECOVERY_RECORD_MAX_CHARS ? JSON.parse(raw) as Record<string, unknown> : null; if (!parsed || parsed.version !== 1 || typeof parsed.expiresAt !== "number" || !Number.isFinite(parsed.expiresAt) || parsed.expiresAt <= Date.now() || parsed.expiresAt > Date.now() + RECOVERY_MAX_AGE_MS) sessionStorage.removeItem(key); else if (key !== target) active += 1; } catch { sessionStorage.removeItem(key); } }
    const serialized = JSON.stringify(value); if (active >= RECOVERY_RECORD_LIMIT || serialized.length > RECOVERY_RECORD_MAX_CHARS) return false; sessionStorage.setItem(target, serialized); return true;
  } catch { return false; }
}
function clearRecovery(sourceId: string, scope: ExtractionScope): void { try { sessionStorage.removeItem(storageKey(sourceId, scope)); } catch { /* no persisted state */ } }
function expected(recovery: Recovery): Partial<Pick<ExtractionReconciliation, "run_id" | "document_id" | "provider" | "model" | "prompt_version" | "input_hash">> { return recovery.identity ?? {}; }
function safeFailure(error: ExtractionRequestError): string {
  const messages: Record<string, string> = {
    provider_not_configured: "The extraction provider is not configured.", provider_not_verified: "The provider is configured but not currently verified.",
    provider_timeout: "The provider did not finish within its configured time.", provider_unavailable: "The extraction provider is unavailable.",
    provider_failed: "The extraction provider could not complete this request.", invalid_provider_response: "The provider returned an unusable response.",
    database_unavailable: "The local database is unavailable.", extraction_already_in_progress: "This extraction is still pending.", ambiguous_outcome: "The extraction outcome is not yet known.",
  }; return messages[error.code ?? ""] ?? "The extraction outcome could not be confirmed safely.";
}

type ExtractionPanelProps = { document?: SourceDocumentRead; sourceId?: string; scope?: ExtractionScope };
export function ExtractionPanel(props: ExtractionPanelProps) {
  const location = useLocation(); const navigate = useNavigate(); const locationScope = scopeFromLocation(location.search);
  const document = props.document; const sourceId = document?.source_id ?? props.sourceId ?? ""; const documentId = document?.id ?? null; const scope = props.scope ?? locationScope;
  const scopeIdentity = scope ? scopeKey(scope) : "invalid";
  const [config, setConfig] = useState<ExtractionConfiguration | null>(null); const [phase, setPhase] = useState<Phase>("loading");
  const [message, setMessage] = useState("Checking extraction configuration…"); const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [elapsed, setElapsed] = useState(0); const active = useRef<AbortController | null>(null); const generation = useRef(0); const mounted = useRef(true);
  const submitting = useRef(false); const terminal = phase === "completed" || phase === "failed";
  const complete = useCallback((runId: string, exactScope: ExtractionScope) => { clearRecovery(sourceId, exactScope); setRecovery(null); setPhase("completed"); setMessage("Extraction completed. Opening proposals for review."); navigate(`/proposals?run=${runId}`); }, [navigate, sourceId]);
  const applyStatus = useCallback((result: ExtractionReconciliation, current: Recovery) => {
    const expectedProject = projectForScope(current.scope);
    if (result.operation_id !== current.operationId || (current.documentId !== null && result.document_id !== current.documentId) || result.provider !== current.provider || result.model !== current.model || result.prompt_version !== current.promptVersion || (expectedProject !== undefined && result.project_id !== expectedProject) || (current.identity && (result.run_id !== current.identity.run_id || result.input_hash !== current.identity.input_hash))) return false;
    const next: Recovery = { ...current, documentId: result.document_id, identity: { run_id: result.run_id, document_id: result.document_id, provider: result.provider, model: result.model, prompt_version: result.prompt_version, input_hash: result.input_hash } };
    if (result.run_status === "completed") { complete(result.run_id, current.scope); return true; }
    if (result.run_status === "failed") { clearRecovery(sourceId, current.scope); setRecovery(null); setPhase("failed"); setMessage("Extraction failed. You may explicitly try again."); return true; }
    writeRecovery(next); setRecovery(next); setPhase("pending"); setMessage("The extraction is still pending. No additional provider request was made."); return true;
  }, [complete, sourceId]);
  const check = useCallback(async (current: Recovery, poll = false) => {
    const requestGeneration = ++generation.current; active.current?.abort(); const controller = new AbortController(); active.current = controller; setPhase("checking"); setMessage("Checking the exact operation status…");
    const deadline = Date.now() + (poll ? POLL_LIMIT * POLL_INTERVAL_MS + 1_000 : 1_000); let count = 0; let currentRecovery = current;
    try {
      do {
        const result = await reconcileMemoryProposalOperation(currentRecovery.sourceId, currentRecovery.operationId, currentRecovery.scope, expected(currentRecovery), controller.signal);
        if (!mounted.current || requestGeneration !== generation.current) return;
        if (!applyStatus(result, currentRecovery)) { setPhase("pending"); setMessage("The status response did not match this exact extraction identity."); return; }
        if (result.run_status !== "pending") return;
        currentRecovery = { ...currentRecovery, documentId: result.document_id, identity: { run_id: result.run_id, document_id: result.document_id, provider: result.provider, model: result.model, prompt_version: result.prompt_version, input_hash: result.input_hash } };
        count += 1; if (!poll || count >= POLL_LIMIT || Date.now() >= deadline) return;
        await new Promise<void>((resolve) => window.setTimeout(resolve, POLL_INTERVAL_MS));
      } while (!controller.signal.aborted);
    } catch (error) { if (!controller.signal.aborted && requestGeneration === generation.current) { setPhase("pending"); setMessage(error instanceof ExtractionRequestError ? safeFailure(error) : "The extraction outcome is not yet known."); } }
    finally { if (active.current === controller) active.current = null; }
  }, [applyStatus]);
  useEffect(() => {
    mounted.current = true; const controller = new AbortController();
    if (!scope || !isProjectId(sourceId)) { setPhase("unavailable"); setMessage("The extraction scope is invalid."); return () => { mounted.current = false; controller.abort(); }; }
    getExtractionConfiguration(controller.signal).then(value => { if (!mounted.current) return; setConfig(value); const saved = readRecovery(sourceId, documentId, scope, value); if (saved) { setRecovery(saved); setPhase("pending"); setMessage("An unresolved extraction was recovered. Check its exact status before starting more provider work."); } else { setPhase(value.locally_configured ? "ready" : "unavailable"); setMessage(value.locally_configured ? "Document ready for extraction." : "Configure an extraction provider before generating proposals."); } }).catch(() => { if (!controller.signal.aborted) { setPhase("unavailable"); setMessage("Extraction configuration is unavailable."); } });
    return () => { mounted.current = false; generation.current += 1; controller.abort(); active.current?.abort(); };
  }, [documentId, sourceId, location.search, scopeIdentity]);
  useEffect(() => { if (phase !== "submitting") return; const started = Date.now(); const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1_000)), 1_000); return () => window.clearInterval(timer); }, [phase]);
  async function generate() {
    if (!scope || !config || !config.locally_configured || submitting.current || recovery || !window.confirm("Generate proposals from this document now?")) return;
    submitting.current = true; const operationId = crypto.randomUUID(); const current: Recovery = { version: 1, sourceId, documentId, operationId, scope, provider: config.provider, model: config.model, promptVersion: config.prompt_version, expiresAt: Date.now() + Math.min(RECOVERY_MAX_AGE_MS, extractionWaitMs(config.timeout_seconds) + 60_000) };
    if (!writeRecovery(current)) { submitting.current = false; setPhase("unavailable"); setMessage("Extraction cannot start because recovery storage is unavailable."); return; }
    setRecovery(current); setPhase("submitting"); setMessage("Generating proposals…"); setElapsed(0); const controller = new AbortController(); active.current = controller;
    try { const result = await generateMemoryProposals(sourceId, scope, operationId, extractionWaitMs(config.timeout_seconds), controller.signal); const expectedProject = projectForScope(scope); if (result.operation_id !== operationId || (documentId !== null && result.document_id !== documentId) || result.provider !== config.provider || result.model !== config.model || result.prompt_version !== config.prompt_version || (expectedProject !== undefined && result.project_id !== expectedProject)) throw new ExtractionRequestError("ambiguous_outcome"); complete(result.id, scope); }
    catch (error) {
      if (!mounted.current) return; const requestError = error instanceof ExtractionRequestError ? error : new ExtractionRequestError("ambiguous_outcome");
      if (requestError.kind === "cancelled_by_user") { setPhase("stopped"); setMessage("Local waiting stopped. Remote work may still continue."); }
      else if (requestError.code === "provider_not_configured" || requestError.code === "provider_not_verified") { clearRecovery(sourceId, scope); setRecovery(null); setPhase("unavailable"); setMessage(safeFailure(requestError)); }
      else { setPhase("pending"); setMessage(requestError.kind === "local_timeout" ? "Local waiting timed out. The server outcome is not yet known." : safeFailure(requestError)); void check(current, requestError.kind === "local_timeout" || requestError.kind === "ambiguous_outcome"); }
    }
    finally { submitting.current = false; if (active.current === controller) active.current = null; }
  }
  function stop() { if (phase !== "submitting") return; active.current?.abort(); }
  const ready = document ? document.ingestion_status === "extracted" && document.chunk_count > 0 : true;
  return <section aria-labelledby="generation-heading" className="extraction-panel"><div className="section-heading"><div><p className="eyebrow">AI extraction</p><h2 id="generation-heading">Generate proposals</h2></div><span className={`status-badge ${terminal ? "status-complete" : ""}`}>{phase}</span></div>
    {!ready ? <p>No usable extracted chunks are available. Ingest the document before generating proposals.</p> : <><p role="status" aria-live="polite">{message}</p>{phase === "submitting" && <p className="muted">Waiting {elapsed}s. Provider progress is not available.</p>}{config?.locally_configured && !config.provider_verified && <p className="muted">Provider configured locally; live readiness is not verified.</p>}
      <div className="button-row">{(phase === "ready" || phase === "failed") && <button type="button" onClick={() => void generate()}>{phase === "failed" ? "Try again" : "Generate proposals"}</button>}{phase === "submitting" && <button className="secondary" type="button" onClick={stop}>Stop waiting</button>}{recovery && phase !== "submitting" && <button type="button" onClick={() => void check(recovery)}>Check status</button>}</div>
      {config && <details className="advanced-disclosure"><summary>Extraction details</summary><dl><div><dt>Provider</dt><dd>{config.provider}</dd></div><div><dt>Model</dt><dd>{config.model}</dd></div><div><dt>Configured timeout</dt><dd>{config.timeout_seconds}s plus 5s transport margin</dd></div>{recovery && <div><dt>Operation</dt><dd>{recovery.operationId}</dd></div>}</dl></details>}
    </>}
  </section>;
}
