import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { ApiConflictError, expireMemory, getContradictions, getMemory, getSimilarities, isProjectId, listMemories, listMemorySources, listProjects, MemoryNotFoundError, refineMemory, supersedeMemory, type ContradictionRead, type LinkedSource, type MemoryRead, type MemoryStatus, type ProjectRead, type SimilarityRead } from "./api/client";
import { Advanced, PageHeader } from "./Workspace";

const PAGE = 20;
const timestamp = (value: string | null) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Not supplied";
const score = (value: number | null) => value === null ? "Not available" : value.toFixed(3);

export function Memories() {
  const [items, setItems] = useState<MemoryRead[]>([]);
  const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [projectsState, setProjectsState] = useState<"loading" | "ready" | "error">("loading");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0), [offset, setOffset] = useState(0);
  const [project, setProject] = useState(""), [status, setStatus] = useState<MemoryStatus | "">("");
  const [confidence, setConfidence] = useState(""), [importance, setImportance] = useState("");
  const [applied, setApplied] = useState(new URLSearchParams()), [validation, setValidation] = useState("");
  const filterError = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    listProjects(100, 0, controller.signal)
      .then(value => { setProjects(value); setProjectsState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setProjectsState("error"); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController(), query = new URLSearchParams(applied);
    query.set("limit", String(PAGE)); query.set("offset", String(offset)); setState("loading");
    listMemories(query, controller.signal).then(value => { setItems(value); setState("ready"); }).catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [applied, offset, attempt]);

  function apply(event: FormEvent) {
    event.preventDefault();
    const confidenceValue = confidence === "" ? null : Number(confidence), importanceValue = importance === "" ? null : Number(importance);
    if (project && !isProjectId(project)) setValidation("Select a valid Project.");
    else if (confidenceValue !== null && (!Number.isFinite(confidenceValue) || confidenceValue < 0 || confidenceValue > 1)) setValidation("Confidence must be between 0 and 1.");
    else if (importanceValue !== null && (!Number.isFinite(importanceValue) || importanceValue < 0 || importanceValue > 1)) setValidation("Importance must be between 0 and 1.");
    else {
      const query = new URLSearchParams();
      if (project) query.set("project_id", project);
      if (status) query.set("status", status);
      if (confidenceValue !== null) query.set("confidence_min", String(confidenceValue));
      if (importanceValue !== null) query.set("importance_min", String(importanceValue));
      setValidation(""); setOffset(0); setApplied(query); return;
    }
    setTimeout(() => filterError.current?.focus(), 0);
  }

  return <><PageHeader eyebrow="Knowledge library" title="Memories" description="Browse persisted knowledge and inspect its quality and provenance." />
    <section className="panel workspace-panel" aria-labelledby="memory-list" aria-live="polite" aria-busy={state === "loading"}>
      <form className="filter-toolbar" onSubmit={apply} noValidate aria-labelledby="memory-filters">
        <h2 id="memory-filters" className="sr-only">Memory filters</h2>
        <label htmlFor="memory-project">Project</label>
        <input id="memory-project" list="memory-project-options" value={project} placeholder="All projects or exact Project UUID" onChange={event => setProject(event.target.value.trim())} />
        <datalist id="memory-project-options">{projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</datalist>
        <label htmlFor="memory-status">Status</label>
        <select id="memory-status" value={status} onChange={event => setStatus(event.target.value as MemoryStatus | "")}>
          <option value="">All statuses</option><option value="active">Active</option><option value="expired">Expired</option><option value="superseded">Superseded</option><option value="archived">Archived</option><option value="invalid">Invalid</option>
        </select>
        <button type="submit">Apply filters</button>
        <Advanced label="Advanced filters"><div className="filter-grid">
          <label htmlFor="memory-confidence">Minimum confidence <span>(0–1)</span></label><input id="memory-confidence" type="number" min="0" max="1" step="0.01" value={confidence} onChange={event => setConfidence(event.target.value)} />
          <label htmlFor="memory-importance">Minimum importance <span>(0–1)</span></label><input id="memory-importance" type="number" min="0" max="1" step="0.01" value={importance} onChange={event => setImportance(event.target.value)} />
        </div></Advanced>
        {projectsState === "error" && <p className="toolbar-warning" role="alert">Project suggestions could not be loaded. An exact Project UUID can still be entered.</p>}
        {validation && <p ref={filterError} tabIndex={-1} role="alert" className="field-error">{validation}</p>}
      </form>
      <div className="section-heading"><h2 id="memory-list">Memory list</h2><span className="result-count">Page {offset / PAGE + 1}</span></div>
      {state === "loading" && <p>Loading Memories…</p>}
      {state === "error" && <div className="empty-state"><p>Memories could not be loaded safely.</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></div>}
      {state === "ready" && items.length === 0 && <p className="empty-state">No Memories match these filters.</p>}
      {state === "ready" && items.length > 0 && <ol className="memory-list compact-content-list">{items.map(memory => <li key={memory.id}>
        <div className="content-row__main"><h3><Link to={`/memories/${memory.id}`}>{memory.title ?? "Untitled Memory"}</Link></h3>{memory.summary && <p dir="auto">{memory.summary}</p>}</div>
        <div className="content-row__meta"><span className="status-label status-label--neutral">{memory.status}</span><span>{memory.memory_type}</span><span>Confidence {memory.confidence}</span><span>Importance {memory.importance}</span><span>{memory.project_id ? <Link to={`/projects/${memory.project_id}`}>Project</Link> : "Unassigned"}</span></div>
      </li>)}</ol>}
      <nav className="pagination" aria-label="Memory pages"><button className="secondary" type="button" disabled={offset === 0 || state === "loading"} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button><button className="secondary" type="button" disabled={state === "loading" || items.length < PAGE} onClick={() => setOffset(offset + PAGE)}>Next</button></nav>
    </section>
  </>;
}

function Advisory({ title, result, state, kind }: { title: string; result: SimilarityRead | ContradictionRead | null; state: "loading" | "ready" | "error"; kind: "similarity" | "contradiction" }) { const candidates = result?.candidates ?? []; return <section className="advisory" aria-labelledby={`${kind}-heading`} aria-busy={state === "loading"}><h2 id={`${kind}-heading`}>{title}</h2><p><strong>Read-only advisory:</strong> review these signals; no Memory is changed automatically.</p>{state === "loading" && <p>Loading {kind} advisories…</p>}{state === "error" && <p>{title} could not be loaded safely.</p>}{state === "ready" && candidates.length === 0 && <p>No advisory candidates found.</p>}{state === "ready" && candidates.length > 0 && <ul className="advisory-list">{candidates.map(c => <li key={c.memory_id}><Link to={`/memories/${c.memory_id}`}>Related Memory</Link><p>{c.reason}</p><p className="chunk-meta">Classification: {c.classification} · Lexical: {score(c.lexical_similarity)} · Semantic: {score(c.semantic_similarity)}</p>{"evidence_type" in c && <p className="chunk-meta">Evidence: {c.evidence_type} · {c.target_state} → {c.candidate_state}</p>}</li>)}</ul>}</section>; }

export function MemoryDetail() {
  const { memoryId = "" } = useParams(); const valid = isProjectId(memoryId); const [memory, setMemory] = useState<MemoryRead | null>(null); const [sources, setSources] = useState<LinkedSource[]>([]); const [similar, setSimilar] = useState<SimilarityRead | null>(null); const [contradictions, setContradictions] = useState<ContradictionRead | null>(null); const [state, setState] = useState<"loading" | "ready" | "error" | "missing" | "invalid">(valid ? "loading" : "invalid"); const [advisoryState, setAdvisoryState] = useState<"loading" | "ready" | "error">("loading"); const [attempt, setAttempt] = useState(0); const [busy, setBusy] = useState(false); const [confidence, setConfidence] = useState(""); const [importance, setImportance] = useState(""); const [replacement, setReplacement] = useState(""); const [message, setMessage] = useState(""); const statusRef = useRef<HTMLDivElement>(null); const controller = useRef<AbortController | null>(null);
  useEffect(() => { if (!valid) return; const c = new AbortController(); controller.current = c; setState("loading"); setAdvisoryState("loading"); Promise.all([getMemory(memoryId, c.signal), listMemorySources(memoryId, c.signal)]).then(([m, s]) => { setMemory(m); setSources(s); setConfidence(String(m.confidence)); setImportance(String(m.importance)); setState("ready"); Promise.all([getSimilarities(memoryId, c.signal), getContradictions(memoryId, c.signal)]).then(([a, b]) => { setSimilar(a); setContradictions(b); setAdvisoryState("ready"); }).catch(() => { if (!c.signal.aborted) setAdvisoryState("error"); }); }).catch(e => { if (!c.signal.aborted) setState(e instanceof MemoryNotFoundError ? "missing" : "error"); }); return () => c.abort(); }, [memoryId, valid, attempt]);
  async function refresh(c: AbortController) { const fresh = await getMemory(memoryId, c.signal); setMemory(fresh); setConfidence(String(fresh.confidence)); setImportance(String(fresh.importance)); }
  async function act(kind: "quality" | "supersede" | "expire") { if (busy || !memory) return; const confidenceValue = Number(confidence), importanceValue = Number(importance); if (kind === "quality" && (!Number.isFinite(confidenceValue) || confidenceValue < 0 || confidenceValue > 1 || !Number.isFinite(importanceValue) || importanceValue < 0 || importanceValue > 1)) { setMessage("Confidence and importance must each be between 0 and 1."); setTimeout(() => statusRef.current?.focus(), 0); return; } if (kind === "supersede" && (!isProjectId(replacement) || replacement === memory.id)) { setMessage(replacement === memory.id ? "A Memory cannot supersede itself." : "Enter a valid replacement Memory UUID."); setTimeout(() => statusRef.current?.focus(), 0); return; } if ((kind === "supersede" || kind === "expire") && !window.confirm(`Confirm ${kind} Memory?`)) return; const c = new AbortController(); controller.current?.abort(); controller.current = c; setBusy(true); setMessage(""); try { if (kind === "quality") await refineMemory(memory.id, { confidence: confidenceValue, importance: importanceValue }, c.signal); else if (kind === "supersede") await supersedeMemory(memory.id, replacement, c.signal); else await expireMemory(memory.id, c.signal); await refresh(c); setMessage(`${kind === "quality" ? "Quality" : kind === "supersede" ? "Supersession" : "Expiration"} completed.`); setTimeout(() => statusRef.current?.focus(), 0); } catch (e) { if (!c.signal.aborted) { setBusy(false); setMessage(e instanceof ApiConflictError ? "The Memory changed. Refresh and try again." : "The action could not be completed safely."); setTimeout(() => statusRef.current?.focus(), 0); } } finally { if (!c.signal.aborted) setBusy(false); } }
  if (!valid || state === "invalid") return <section className="panel"><h1>Invalid Memory address</h1><p>The Memory identifier is malformed.</p><Link to="/memories">Back to Memories</Link></section>;
  return <><header className="page-header"><p className="eyebrow">Memory detail</p><h1>{memory?.title ?? "Memory"}</h1></header><section className="panel" aria-live="polite" aria-busy={state === "loading"}>{state === "loading" && <p>Loading Memory…</p>}{state === "missing" && <><h2>Memory not found</h2><p>The requested Memory does not exist.</p></>}{state === "error" && <><h2>Memory unavailable</h2><p>The Memory could not be loaded safely.</p><button type="button" onClick={() => setAttempt(v => v + 1)}>Retry</button></>}{state === "ready" && memory && <><div ref={statusRef} tabIndex={-1} role="status">Status: {memory.status}{message && ` · ${message}`}</div><h2>Content</h2><pre className="evidence">{memory.content}</pre><dl className="detail-list"><div><dt>ID</dt><dd>{memory.id}</dd></div><div><dt>Summary</dt><dd>{memory.summary ?? "Not supplied"}</dd></div><div><dt>Type</dt><dd>{memory.memory_type}</dd></div><div><dt>Project</dt><dd>{memory.project_id ? <Link to={`/projects/${memory.project_id}`}>{memory.project_id}</Link> : "Unassigned"}</dd></div><div><dt>Legacy source</dt><dd>{memory.source ?? "Not supplied"}</dd></div><div><dt>Confidence / importance</dt><dd>{memory.confidence} / {memory.importance}</dd></div><div><dt>Event time</dt><dd>{timestamp(memory.event_time)}</dd></div><div><dt>Expires</dt><dd>{timestamp(memory.expires_at)}</dd></div><div><dt>Supersedes</dt><dd>{memory.supersedes_id ? <Link to={`/memories/${memory.supersedes_id}`}>{memory.supersedes_id}</Link> : "None"}</dd></div><div><dt>Created / updated</dt><dd>{timestamp(memory.created_at)} / {timestamp(memory.updated_at)}</dd></div></dl><section aria-labelledby="provenance-heading"><h2 id="provenance-heading">Source and evidence provenance</h2>{sources.length === 0 ? <p>No normalized Source links.</p> : <ul className="advisory-list">{sources.map(s => <li key={s.link_id}><Link to={`/sources/${s.source_id}`}>{s.name}</Link><p>Type: {s.source_type} · Location/evidence: {s.source_location ?? "Not supplied"}</p>{s.reference && <p className="evidence">Reference: {s.reference}</p>}<p className="chunk-meta">Linked: {timestamp(s.linked_at)} · Checksum: {s.checksum ?? "Not supplied"}</p></li>)}</ul>}</section>{memory.status === "active" && <section aria-labelledby="quality-heading"><h2 id="quality-heading">Quality refinement</h2><label htmlFor="quality-confidence">Confidence</label><input id="quality-confidence" type="number" min="0" max="1" step="0.01" value={confidence} disabled={busy} onChange={e => setConfidence(e.target.value)}/><label htmlFor="quality-importance">Importance</label><input id="quality-importance" type="number" min="0" max="1" step="0.01" value={importance} disabled={busy} onChange={e => setImportance(e.target.value)}/><button type="button" disabled={busy} onClick={() => act("quality")}>Save quality</button><h2>Lifecycle actions</h2><label htmlFor="replacement-memory">Replacement Memory UUID</label><input id="replacement-memory" value={replacement} disabled={busy} onChange={e => setReplacement(e.target.value.trim())}/><div className="actions"><button type="button" disabled={busy} onClick={() => act("supersede")}>Supersede Memory</button><button type="button" disabled={busy} onClick={() => act("expire")}>Expire Memory</button></div></section>}<Advisory title="Similarities" result={similar} state={advisoryState} kind="similarity"/><Advisory title="Contradictions" result={contradictions} state={advisoryState} kind="contradiction"/><Link className="back-link" to="/memories">Back to Memories</Link></>}</section></>;
}
