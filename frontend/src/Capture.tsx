import { FormEvent, KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  CaptureRevisionConflictError, type CaptureItem, type CaptureQuery, type CaptureScope, type CaptureState,
  convertCapture, createCapture, detailCapture, editCapture, listProjects, queryCaptures,
  reassignCapture, resolveCaptureSource, transitionCapture, type ProjectRead, type SourceRead,
} from "./api/client";
import { PageHeader } from "./Workspace";
import { ExtractionPanel } from "./ExtractionPanel";
import { BidiText, TechnicalText } from "./i18n/BidiText";
import { formatDateTime } from "./i18n/format";
import { activeLanguage } from "./i18n";

export const CAPTURE_CREATED_EVENT = "second-brain:capture-created";
const UNASSIGNED = "unassigned";
const scopeFrom = (value: string): CaptureScope => value === UNASSIGNED ? { unassigned: true } : { project_id: value };
const belongs = (item: CaptureItem, value: string) => value === UNASSIGNED ? item.project_id === null : item.project_id === value;
const idempotencyKey = () => crypto.randomUUID();
type CaptureNoticeKind = "alert" | "status";
type CaptureNotice =
  | { key: "captureLoadedOne" | "capturesLoadedMany"; count: number; kind?: CaptureNoticeKind }
  | { key: "projectsUnavailableUnassigned" | "enterText" | "saving" | "saveFailed" | "loadingCaptures" | "noCaptures" | "capturesUnavailable" | "projectsUnavailable" | "loadingExact" | "exactLoaded" | "exactUnavailable" | "updated" | "revisionConflict" | "actionFailed" | "converted" | "sourceReopened" | "sourceUnavailable"; count?: never; kind?: CaptureNoticeKind };
const stateKey = (state: CaptureState): "capture.pending" | "capture.processed" | "capture.discarded" => `capture.${state}`;
const noticeText = (t: TFunction, notice: CaptureNotice): string => "count" in notice && notice.count !== undefined
  ? t(`capture.${notice.key}`, { count: notice.count })
  : t(`capture.${notice.key}`);
const editableTarget = (target: EventTarget | null) => {
  const element = target instanceof Element ? target : null;
  return Boolean(element?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])"));
};

export function QuickCapture({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const { t } = useTranslation();
  const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [content, setContent] = useState("");
  const [scopeValue, setScopeValue] = useState(UNASSIGNED);
  const [status, setStatus] = useState<CaptureNotice | null>(null);
  const [projectError, setProjectError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const logical = useRef<{ signature: string; key: string } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { const controller = new AbortController(); listProjects(100, 0, controller.signal).then(value => { setProjects(value); setProjectError(false); }).catch(() => { if (!controller.signal.aborted) setProjectError(true); }); return () => controller.abort(); }, []);
  useEffect(() => { contentRef.current?.focus(); }, []);
  const close = useCallback(() => { if (!submitting) onClose(); }, [onClose, submitting]);
  function keys(event: ReactKeyboardEvent) {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key !== "Tab" || !dialog.current) return;
    const focusable = [...dialog.current.querySelectorAll<HTMLElement>("button:not(:disabled), textarea:not(:disabled), select:not(:disabled)")];
    if (!focusable.length) return;
    const first = focusable[0], last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (submitting) return;
    if (!content.trim()) { setStatus({ key: "enterText", kind: "alert" }); contentRef.current?.focus(); return; }
    const signature = JSON.stringify([content, scopeValue]);
    if (logical.current?.signature !== signature) logical.current = { signature, key: idempotencyKey() };
    setSubmitting(true); setStatus({ key: "saving" });
    try {
      const item = await createCapture(content, scopeFrom(scopeValue), logical.current.key);
      setStatus(null); setContent(""); logical.current = null;
      window.dispatchEvent(new CustomEvent(CAPTURE_CREATED_EVENT, { detail: { projectId: item.project_id } }));
      onSuccess(); onClose();
    } catch { setStatus({ key: "saveFailed", kind: "alert" }); }
    finally { setSubmitting(false); }
  }
  return <div className="modal-backdrop"><div ref={dialog} className="capture-modal" role="dialog" aria-modal="true" aria-labelledby="capture-title" onKeyDown={keys}>
    <h2 id="capture-title">{t("capture.quickTitle")}</h2><p>{t("capture.quickDescription")}</p>
    <form onSubmit={submit}><label htmlFor="quick-content">{t("capture.textLabel")}</label><textarea ref={contentRef} id="quick-content" value={content} maxLength={8000} onChange={e => setContent(e.target.value)} disabled={submitting} />
      <label htmlFor="quick-scope">{t("capture.exactScope")}</label><select id="quick-scope" value={scopeValue} onChange={e => setScopeValue(e.target.value)} disabled={submitting}><option value={UNASSIGNED}>{t("capture.unassigned")}</option>{projects.map(p => <option key={p.id} value={p.id} dir="auto">{p.name}</option>)}</select>
      {projectError && <p className="capture-status" role="alert">{t("capture.projectsUnavailableUnassigned")}</p>}
      <p className="capture-status" role={status?.kind ?? "status"} aria-live="polite">{status ? noticeText(t, status) : ""}</p>
      <div className="button-row"><button type="submit" disabled={submitting}>{t(submitting ? "capture.saving" : "capture.save")}</button><button className="secondary" type="button" onClick={close} disabled={submitting}>{t("capture.cancel")}</button></div>
    </form>
  </div></div>;
}

export function CaptureLauncher() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false); const [saved, setSaved] = useState(false); const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => { setOpen(false); requestAnimationFrame(() => button.current?.focus()); }, []);
  const launch = useCallback(() => { setSaved(false); setOpen(true); }, []);
  useEffect(() => { const handler = (event: globalThis.KeyboardEvent) => { if (open || event.isComposing || editableTarget(event.target)) return; if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "c") { event.preventDefault(); launch(); } }; document.addEventListener("keydown", handler); return () => document.removeEventListener("keydown", handler); }, [launch, open]);
  return <><button ref={button} type="button" className="capture-launcher" onClick={launch} aria-keyshortcuts="Control+Shift+C">{t("common.capture")}</button><p className="capture-status" role="status" aria-live="polite">{saved ? t("common.captureSaved") : ""}</p>{open && <QuickCapture onClose={close} onSuccess={() => setSaved(true)} />}</>;
}

export function CaptureInbox() {
  const { t } = useTranslation();
  const [projects, setProjects] = useState<ProjectRead[]>([]); const [scopeValue, setScopeValue] = useState(UNASSIGNED); const [state, setState] = useState<CaptureState>("pending");
  const [search, setSearch] = useState(""); const [appliedSearch, setAppliedSearch] = useState(""); const [requestAttempt, setRequestAttempt] = useState(0); const [items, setItems] = useState<CaptureItem[]>([]); const [next, setNext] = useState<string | null>(null); const [stack, setStack] = useState<Array<string | undefined>>([]);
  const [selected, setSelected] = useState<CaptureItem | null>(null); const [source, setSource] = useState<SourceRead | null>(null); const [notice, setNotice] = useState<CaptureNotice | null>(null); const [loading, setLoading] = useState(false); const [edit, setEdit] = useState(""); const [target, setTarget] = useState(UNASSIGNED);
  const snapshot = useRef({ scopeValue, state, appliedSearch }); snapshot.current = { scopeValue, state, appliedSearch };
  const generation = useRef(0); const loadController = useRef<AbortController | null>(null);
  const invalidate = useCallback(() => { generation.current += 1; loadController.current?.abort(); setNext(null); setStack([]); setSelected(null); setSource(null); }, []);
  const load = useCallback(async (cursor?: string, direction?: "next" | "previous") => { const requestGeneration = ++generation.current; loadController.current?.abort(); const controller = new AbortController(); loadController.current = controller; setNext(null); setLoading(true); setNotice({ key: "loadingCaptures" }); const current = snapshot.current; const request: CaptureQuery = { scope: scopeFrom(current.scopeValue), states: [current.state], page_size: 25, ...(current.appliedSearch ? { query: current.appliedSearch } : {}), ...(cursor ? { cursor } : {}) }; try { const page = await queryCaptures(request, controller.signal); if (requestGeneration !== generation.current) return; setItems(page.items); setNext(page.next_cursor); setSelected(null); setSource(null); if (direction === "next") setStack(s => [...s, cursor]); else if (direction === "previous") setStack(s => s.slice(0, -1)); setNotice(page.items.length ? { key: page.items.length === 1 ? "captureLoadedOne" : "capturesLoadedMany", count: page.items.length } : { key: "noCaptures" }); } catch { if (!controller.signal.aborted && requestGeneration === generation.current) setNotice({ key: "capturesUnavailable", kind: "alert" }); } finally { if (requestGeneration === generation.current) { setLoading(false); loadController.current = null; } } }, []);
  useEffect(() => { const controller = new AbortController(); listProjects(100, 0, controller.signal).then(setProjects).catch(() => setNotice({ key: "projectsUnavailable", kind: "alert" })); return () => controller.abort(); }, []);
  useEffect(() => { setStack([]); void load(); }, [scopeValue, state, appliedSearch, requestAttempt, load]);
  useEffect(() => () => { generation.current += 1; loadController.current?.abort(); }, []);
  useEffect(() => { const handler = (event: Event) => { const projectId = (event as CustomEvent<{projectId: string | null}>).detail.projectId; if (state === "pending" && !appliedSearch && ((scopeValue === UNASSIGNED && projectId === null) || scopeValue === projectId)) void load(); }; window.addEventListener(CAPTURE_CREATED_EVENT, handler); return () => window.removeEventListener(CAPTURE_CREATED_EVENT, handler); }, [state, appliedSearch, scopeValue, load]);
  async function select(item: CaptureItem) { setNotice({ key: "loadingExact" }); try { const found = await detailCapture(item.id, scopeFrom(scopeValue)); setSelected(found); setEdit(found.content); setTarget(found.project_id ?? UNASSIGNED); setSource(null); setNotice({ key: "exactLoaded" }); } catch { setNotice({ key: "exactUnavailable", kind: "alert" }); } }
  const reconcile = (item: CaptureItem) => { const sameScope = belongs(item, scopeValue); const remains = sameScope && item.state === state; setSelected(sameScope ? item : null); setEdit(item.content); if (!remains) setItems(xs => xs.filter(x => x.id !== item.id)); else setItems(xs => xs.map(x => x.id === item.id ? item : x)); };
  async function mutate(action: () => Promise<CaptureItem>) { try { const item = await action(); reconcile(item); setNotice({ key: "updated" }); } catch (error) { if (error instanceof CaptureRevisionConflictError) { reconcile(error.item); setNotice({ key: "revisionConflict", kind: "alert" }); } else setNotice({ key: "actionFailed", kind: "alert" }); } }
  async function convert() { if (!selected) return; try { const result = await convertCapture(selected.id, scopeFrom(scopeValue), selected.revision); reconcile(result.capture); setSource(result.source); setNotice({ key: "converted" }); } catch (error) { if (error instanceof CaptureRevisionConflictError) { reconcile(error.item); setNotice({ key: "revisionConflict", kind: "alert" }); } else setNotice({ key: "actionFailed", kind: "alert" }); } }
  async function reopen() { if (!selected) return; try { setSource(await resolveCaptureSource(selected.id, scopeFrom(scopeValue))); setNotice({ key: "sourceReopened" }); } catch { setNotice({ key: "sourceUnavailable", kind: "alert" }); } }
  function submitSearch(event: FormEvent) { event.preventDefault(); invalidate(); setAppliedSearch(search.trim()); setRequestAttempt(value => value + 1); }
  return <><PageHeader eyebrow={t("capture.inboxEyebrow")} title={t("capture.inboxTitle")} description={t("capture.inboxDescription")} />
    <section className="panel workspace-panel capture-toolbar">
      <div className="state-tabs" role="tablist" aria-label={t("capture.stateLabel")}>{(["pending", "processed", "discarded"] as CaptureState[]).map(value => <button key={value} role="tab" aria-selected={state === value} className={state === value ? "active" : "secondary"} type="button" onClick={() => { invalidate(); setState(value); }}>{t(stateKey(value))}</button>)}</div>
      <form className="filter-toolbar" onSubmit={submitSearch}>
        <label htmlFor="inbox-scope">{t("capture.exactScope")}</label><select id="inbox-scope" value={scopeValue} onChange={event => { invalidate(); setScopeValue(event.target.value); }}><option value={UNASSIGNED}>{t("capture.unassigned")}</option>{projects.map(project => <option key={project.id} value={project.id} dir="auto">{project.name}</option>)}</select>
        <label htmlFor="inbox-search">{t("capture.lexicalSearch")}</label><input id="inbox-search" value={search} maxLength={200} onChange={event => setSearch(event.target.value)} />
        <button type="submit">{t("capture.search")}</button><button className="secondary" type="button" onClick={() => { invalidate(); setSearch(""); setAppliedSearch(""); setRequestAttempt(value => value + 1); }}>{t("capture.clearSearch")}</button>
      </form>
    </section>
    <p className="capture-status" role={notice?.kind ?? "status"} aria-live="polite">{notice ? noticeText(t, notice) : ""}</p>
    <section className="panel workspace-panel" aria-labelledby="capture-list-heading" aria-busy={loading}>
      <h2 id="capture-list-heading">{t("capture.listHeading", { state: t(stateKey(state)) })}</h2>
      <ul className="capture-list neutral-record-list">{items.map(item => <li key={item.id}><button type="button" onClick={() => void select(item)}><BidiText className="hostile-text">{item.content}</BidiText><small>{t(stateKey(item.state))}</small></button></li>)}</ul>
      <div className="button-row">{stack.length > 0 && <button className="secondary" type="button" onClick={() => void load(stack.at(-2), "previous")}>{t("capture.previousPage")}</button>}{next && <button className="secondary" type="button" onClick={() => void load(next, "next")}>{t("capture.nextPage")}</button>}</div>
    </section>
    {selected && <section className="capture-drawer capture-detail" role="dialog" aria-modal="false" aria-labelledby="capture-detail-heading">
      <div className="section-heading"><h2 id="capture-detail-heading">{t("capture.detailTitle")}</h2><button className="icon-button" type="button" aria-label={t("capture.closeDetail")} onClick={() => { setSelected(null); setSource(null); }}>×</button></div>
      <p><BidiText className="hostile-text">{selected.content}</BidiText></p>
      <details className="advanced-disclosure"><summary>{t("capture.recordMetadata")}</summary><dl><div><dt>{t("capture.state")}</dt><dd>{t(stateKey(selected.state))}</dd></div><div><dt>{t("capture.revision")}</dt><dd><TechnicalText>{String(selected.revision)}</TechnicalText></dd></div></dl></details>
      {selected.state === "pending" && <div className="capture-detail-sections">
        <section aria-labelledby="capture-edit-heading"><h3 id="capture-edit-heading">{t("capture.editTitle")}</h3><label htmlFor="capture-edit">{t("capture.plainText")}</label><textarea id="capture-edit" value={edit} maxLength={8000} onChange={event => setEdit(event.target.value)} /><button type="button" onClick={() => void mutate(() => editCapture(selected.id, scopeFrom(scopeValue), selected.revision, edit))}>{t("capture.saveChanges")}</button></section>
        <section aria-labelledby="capture-reassign-heading"><h3 id="capture-reassign-heading">{t("capture.changeContext")}</h3><label htmlFor="capture-target">{t("capture.moveLabel")}</label><select id="capture-target" value={target} onChange={event => setTarget(event.target.value)}><option value={UNASSIGNED}>{t("capture.unassigned")}</option>{projects.map(project => <option key={project.id} value={project.id} dir="auto">{project.name}</option>)}</select><button type="button" onClick={() => void mutate(() => reassignCapture(selected.id, scopeFrom(scopeValue), scopeFrom(target), selected.revision))}>{t("capture.move")}</button></section>
        <section aria-labelledby="capture-convert-heading"><h3 id="capture-convert-heading">{t("capture.createSource")}</h3><p>{t("capture.convertDescription")}</p><div className="button-row"><button type="button" onClick={() => void convert()}>{t("capture.convert")}</button><button className="secondary" type="button" onClick={() => void mutate(() => transitionCapture(selected.id, "discard", scopeFrom(scopeValue), selected.revision))}>{t("capture.discard")}</button></div></section>
      </div>}
      {selected.state === "discarded" && <button type="button" onClick={() => void mutate(() => transitionCapture(selected.id, "restore", scopeFrom(scopeValue), selected.revision))}>{t("capture.restore")}</button>}
      {selected.state === "processed" && <button type="button" onClick={() => void reopen()}>{t("capture.reopenSource")}</button>}
      {source && <article aria-labelledby="resolved-source"><h3 id="resolved-source">{t("capture.authorizedSource")}</h3><p><BidiText className="hostile-text">{source.name}</BidiText></p><dl><div><dt>{t("capture.type")}</dt><dd><TechnicalText>{source.source_type}</TechnicalText></dd></div><div><dt>{t("capture.created")}</dt><dd><TechnicalText>{formatDateTime(source.created_at, activeLanguage())}</TechnicalText></dd></div></dl><ExtractionPanel sourceId={source.id} scope={selected.project_id === null ? { kind: "unassigned" } : { kind: "project", projectId: selected.project_id }} /></article>}
    </section>}
  </>;
}
