import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";

import {
  ExtractionRequestError, extractionWaitMs, generateMemoryProposals,
  getExtractionConfiguration, isProjectId, reconcileMemoryProposalOperation,
  type ExtractionConfiguration, type ExtractionReconciliation, type ExtractionScope,
  type SourceDocumentRead,
} from "./api/client";
import { TechnicalText } from "./i18n/BidiText";
import { activeLanguage } from "./i18n";
import { formatNumber } from "./i18n/format";

const STORAGE_PREFIX = "second-brain:extraction:v1:";
const RECOVERY_MAX_AGE_MS = 10 * 60_000;
const RECOVERY_RECORD_LIMIT = 20;
const RECOVERY_RECORD_MAX_CHARS = 2_048;
const POLL_INTERVAL_MS = 1_000;
const POLL_LIMIT = 5;
type Phase = "loading" | "ready" | "submitting" | "stopped" | "checking" | "pending" | "completed" | "failed" | "unavailable";
const PHASE_KEYS = {
  loading: "extraction.phaseLoading", ready: "extraction.phaseReady", submitting: "extraction.phaseSubmitting",
  stopped: "extraction.phaseStopped", checking: "extraction.phaseChecking", pending: "extraction.phasePending",
  completed: "extraction.phaseCompleted", failed: "extraction.phaseFailed", unavailable: "extraction.phaseUnavailable",
} as const satisfies Record<Phase, string>;
type Message = "checkingConfiguration" | "completed" | "failed" | "stillPending" | "checkingStatus" | "identityMismatch" | "outcomeUnknown" | "invalidScope" | "recovered" | "ready" | "configureProvider" | "configUnavailable" | "storageUnavailable" | "generating" | "stopped" | "timedOut" | "providerNotConfigured" | "providerNotVerified" | "providerTimeout" | "providerUnavailable" | "providerFailed" | "invalidProviderResponse" | "databaseUnavailable" | "alreadyInProgress" | "safeFailure";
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
function safeFailure(error: ExtractionRequestError): Message {
  const messages: Record<string, Message> = {
    provider_not_configured: "providerNotConfigured", provider_not_verified: "providerNotVerified",
    provider_timeout: "providerTimeout", provider_unavailable: "providerUnavailable",
    provider_failed: "providerFailed", invalid_provider_response: "invalidProviderResponse",
    database_unavailable: "databaseUnavailable", extraction_already_in_progress: "alreadyInProgress", ambiguous_outcome: "outcomeUnknown",
  }; return messages[error.code ?? ""] ?? "safeFailure";
}

type ExtractionPanelProps = { document?: SourceDocumentRead; sourceId?: string; scope?: ExtractionScope };
export function ExtractionPanel(props: ExtractionPanelProps) {
  const { t } = useTranslation();
  const location = useLocation(); const navigate = useNavigate(); const locationScope = scopeFromLocation(location.search);
  const document = props.document; const sourceId = document?.source_id ?? props.sourceId ?? ""; const documentId = document?.id ?? null; const scope = props.scope ?? locationScope;
  const scopeIdentity = scope ? scopeKey(scope) : "invalid";
  const [config, setConfig] = useState<ExtractionConfiguration | null>(null); const [phase, setPhase] = useState<Phase>("loading");
  const [message, setMessage] = useState<Message>("checkingConfiguration"); const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [elapsed, setElapsed] = useState(0); const active = useRef<AbortController | null>(null); const generation = useRef(0); const mounted = useRef(true);
  const submitting = useRef(false); const terminal = phase === "completed" || phase === "failed";
  const complete = useCallback((runId: string, exactScope: ExtractionScope) => { clearRecovery(sourceId, exactScope); setRecovery(null); setPhase("completed"); setMessage("completed"); navigate(`/proposals?run=${runId}`); }, [navigate, sourceId]);
  const applyStatus = useCallback((result: ExtractionReconciliation, current: Recovery) => {
    const expectedProject = projectForScope(current.scope);
    if (result.operation_id !== current.operationId || (current.documentId !== null && result.document_id !== current.documentId) || result.provider !== current.provider || result.model !== current.model || result.prompt_version !== current.promptVersion || (expectedProject !== undefined && result.project_id !== expectedProject) || (current.identity && (result.run_id !== current.identity.run_id || result.input_hash !== current.identity.input_hash))) return false;
    const next: Recovery = { ...current, documentId: result.document_id, identity: { run_id: result.run_id, document_id: result.document_id, provider: result.provider, model: result.model, prompt_version: result.prompt_version, input_hash: result.input_hash } };
    if (result.run_status === "completed") { complete(result.run_id, current.scope); return true; }
    if (result.run_status === "failed") { clearRecovery(sourceId, current.scope); setRecovery(null); setPhase("failed"); setMessage("failed"); return true; }
    writeRecovery(next); setRecovery(next); setPhase("pending"); setMessage("stillPending"); return true;
  }, [complete, sourceId]);
  const check = useCallback(async (current: Recovery, poll = false) => {
    const requestGeneration = ++generation.current; active.current?.abort(); const controller = new AbortController(); active.current = controller; setPhase("checking"); setMessage("checkingStatus");
    const deadline = Date.now() + (poll ? POLL_LIMIT * POLL_INTERVAL_MS + 1_000 : 1_000); let count = 0; let currentRecovery = current;
    try {
      do {
        const result = await reconcileMemoryProposalOperation(currentRecovery.sourceId, currentRecovery.operationId, currentRecovery.scope, expected(currentRecovery), controller.signal);
        if (!mounted.current || requestGeneration !== generation.current) return;
        if (!applyStatus(result, currentRecovery)) { setPhase("pending"); setMessage("identityMismatch"); return; }
        if (result.run_status !== "pending") return;
        currentRecovery = { ...currentRecovery, documentId: result.document_id, identity: { run_id: result.run_id, document_id: result.document_id, provider: result.provider, model: result.model, prompt_version: result.prompt_version, input_hash: result.input_hash } };
        count += 1; if (!poll || count >= POLL_LIMIT || Date.now() >= deadline) return;
        await new Promise<void>((resolve) => window.setTimeout(resolve, POLL_INTERVAL_MS));
      } while (!controller.signal.aborted);
    } catch (error) { if (!controller.signal.aborted && requestGeneration === generation.current) { setPhase("pending"); setMessage(error instanceof ExtractionRequestError ? safeFailure(error) : "outcomeUnknown"); } }
    finally { if (active.current === controller) active.current = null; }
  }, [applyStatus]);
  useEffect(() => {
    mounted.current = true; const controller = new AbortController();
    if (!scope || !isProjectId(sourceId)) { setPhase("unavailable"); setMessage("invalidScope"); return () => { mounted.current = false; controller.abort(); }; }
    getExtractionConfiguration(controller.signal).then(value => { if (!mounted.current) return; setConfig(value); const saved = readRecovery(sourceId, documentId, scope, value); if (saved) { setRecovery(saved); setPhase("pending"); setMessage("recovered"); } else { setPhase(value.locally_configured ? "ready" : "unavailable"); setMessage(value.locally_configured ? "ready" : "configureProvider"); } }).catch(() => { if (!controller.signal.aborted) { setPhase("unavailable"); setMessage("configUnavailable"); } });
    return () => { mounted.current = false; generation.current += 1; controller.abort(); active.current?.abort(); };
  }, [documentId, sourceId, location.search, scopeIdentity]);
  useEffect(() => { if (phase !== "submitting") return; const started = Date.now(); const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1_000)), 1_000); return () => window.clearInterval(timer); }, [phase]);
  async function generate() {
    if (!scope || !config || !config.locally_configured || submitting.current || recovery || !window.confirm(t("extraction.confirmGenerate"))) return;
    submitting.current = true; const operationId = crypto.randomUUID(); const current: Recovery = { version: 1, sourceId, documentId, operationId, scope, provider: config.provider, model: config.model, promptVersion: config.prompt_version, expiresAt: Date.now() + Math.min(RECOVERY_MAX_AGE_MS, extractionWaitMs(config.timeout_seconds) + 60_000) };
    if (!writeRecovery(current)) { submitting.current = false; setPhase("unavailable"); setMessage("storageUnavailable"); return; }
    setRecovery(current); setPhase("submitting"); setMessage("generating"); setElapsed(0); const controller = new AbortController(); active.current = controller;
    try { const result = await generateMemoryProposals(sourceId, scope, operationId, extractionWaitMs(config.timeout_seconds), controller.signal); const expectedProject = projectForScope(scope); if (result.operation_id !== operationId || (documentId !== null && result.document_id !== documentId) || result.provider !== config.provider || result.model !== config.model || result.prompt_version !== config.prompt_version || (expectedProject !== undefined && result.project_id !== expectedProject)) throw new ExtractionRequestError("ambiguous_outcome"); complete(result.id, scope); }
    catch (error) {
      if (!mounted.current) return; const requestError = error instanceof ExtractionRequestError ? error : new ExtractionRequestError("ambiguous_outcome");
      if (requestError.kind === "cancelled_by_user") { setPhase("stopped"); setMessage("stopped"); }
      else if (requestError.code === "provider_not_configured" || requestError.code === "provider_not_verified") { clearRecovery(sourceId, scope); setRecovery(null); setPhase("unavailable"); setMessage(safeFailure(requestError)); }
      else { setPhase("pending"); setMessage(requestError.kind === "local_timeout" ? "timedOut" : safeFailure(requestError)); void check(current, requestError.kind === "local_timeout" || requestError.kind === "ambiguous_outcome"); }
    }
    finally { submitting.current = false; if (active.current === controller) active.current = null; }
  }
  function stop() { if (phase !== "submitting") return; active.current?.abort(); }
  const ready = document ? document.ingestion_status === "extracted" && document.chunk_count > 0 : true;
  return <section aria-labelledby="generation-heading" className="extraction-panel"><div className="section-heading"><div><p className="eyebrow">{t("extraction.eyebrow")}</p><h2 id="generation-heading">{t("extraction.title")}</h2></div><span className={`status-badge ${terminal ? "status-complete" : ""}`}>{t(PHASE_KEYS[phase])}</span></div>
    {!ready ? <p>{t("extraction.noChunks")}</p> : <><p role="status" aria-live="polite">{t(`extraction.${message}`)}</p>{phase === "submitting" && <p className="muted">{t("extraction.waiting", { seconds: formatNumber(elapsed, activeLanguage()) })}</p>}{config?.locally_configured && !config.provider_verified && <p className="muted">{t("extraction.providerUnverified")}</p>}
      <div className="button-row">{(phase === "ready" || phase === "failed") && <button type="button" onClick={() => void generate()}>{t(phase === "failed" ? "extraction.tryAgain" : "extraction.generate")}</button>}{phase === "submitting" && <button className="secondary" type="button" onClick={stop}>{t("extraction.stopWaiting")}</button>}{recovery && phase !== "submitting" && <button type="button" onClick={() => void check(recovery)}>{t("extraction.checkStatus")}</button>}</div>
      {config && <details className="advanced-disclosure"><summary>{t("extraction.details")}</summary><dl><div><dt>{t("extraction.provider")}</dt><dd><TechnicalText>{config.provider}</TechnicalText></dd></div><div><dt>{t("extraction.model")}</dt><dd><TechnicalText>{config.model}</TechnicalText></dd></div><div><dt>{t("extraction.configuredTimeout")}</dt><dd><TechnicalText>{t("extraction.timeoutValue", { seconds: formatNumber(config.timeout_seconds, activeLanguage()) })}</TechnicalText></dd></div>{recovery && <div><dt>{t("extraction.operation")}</dt><dd><TechnicalText>{recovery.operationId}</TechnicalText></dd></div>}</dl></details>}
    </>}
  </section>;
}
