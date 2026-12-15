import { FormEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ContextFacetLimitError, detailContextHub, facetContextHub, listProjects, queryContextHub, type ContextFamily, type ContextHubFacets, type ContextHubItem, type ContextHubPage, type ContextHubQuery, type ContextKind, type ContextState, type ContextTrust, type ProjectRead } from "./api/client";
import { activeLanguage } from "./i18n";
import { BidiText, TechnicalText } from "./i18n/BidiText";
import { formatDateTime, formatNumber } from "./i18n/format";

const FAMILIES: ContextFamily[] = ["local_source", "github", "google_calendar"];
const KINDS: ContextKind[] = ["source_chunk", "repository", "issue", "pull_request", "calendar_event"];
const TRUST: ContextTrust[] = ["local_audited", "quarantined_external"];
const STATES: ContextState[] = ["extracted", "current", "stale", "deleted"];
type LoadState = "idle" | "loading" | "ready" | "error";

function useContextText() {
  const { t } = useTranslation();
  const display = (value: string) => ({ local_source:t("contextHub.localSource"),github:"GitHub",google_calendar:"Google Calendar",source_chunk:t("contextHub.sourceChunk"),repository:t("contextHub.repository"),issue:t("contextHub.issue"),pull_request:t("contextHub.pullRequest"),calendar_event:t("contextHub.calendarEvent"),local_audited:t("contextHub.localAudited"),quarantined_external:t("contextHub.quarantinedExternal"),extracted:t("contextHub.extracted"),current:t("contextHub.current"),stale:t("contextHub.stale"),deleted:t("contextHub.deleted") })[value] ?? t("contextHub.unknown");
  const provenance = (family: ContextFamily) => family === "local_source" ? t("contextHub.localProvenance") : family === "github" ? t("contextHub.githubProvenance") : t("contextHub.calendarProvenance");
  return { t, display, provenance };
}

export function ContextHub() {
  const { t, display, provenance } = useContextText();
  const language = activeLanguage();
  const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [projectsState, setProjectsState] = useState<"loading" | "ready" | "error">("loading");
  const [scope, setScope] = useState("");
  const [query, setQuery] = useState("");
  const [families, setFamilies] = useState(FAMILIES);
  const [kinds, setKinds] = useState<ContextKind[]>([]);
  const [trust, setTrust] = useState<ContextTrust[]>([]);
  const [states, setStates] = useState<ContextState[]>([]);
  const [pageSize, setPageSize] = useState(20);
  const [applied, setApplied] = useState<ContextHubQuery | null>(null);
  const [page, setPage] = useState<ContextHubPage | null>(null);
  const [facets, setFacets] = useState<ContextHubFacets | null>(null);
  const [facetLimited, setFacetLimited] = useState(false);
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [message, setMessage] = useState<string>(() => t("contextHub.initialStatus"));
  const [detail, setDetail] = useState<ContextHubItem | null>(null);
  const [detailState, setDetailState] = useState<LoadState>("idle");
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listProjects(100, 0, controller.signal).then((value) => { setProjects(value); setProjectsState("ready"); }).catch(() => { if (!controller.signal.aborted) setProjectsState("error"); });
    return () => controller.abort();
  }, []);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => { if (detailState === "ready" || detailState === "error") closeRef.current?.focus(); }, [detailState]);

  function invalidate() {
    active.current?.abort(); setApplied(null); setPage(null); setFacets(null); setFacetLimited(false); setDetail(null); setDetailState("idle"); setLoadState("idle");
    setMessage(t("contextHub.controlsChanged"));
  }
  function toggle<T extends string>(value: T, values: T[], setter: (next: T[]) => void) {
    invalidate(); setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  }
  function snapshot(): ContextHubQuery | null {
    if (!scope || families.length === 0) return null;
    return { scope: scope === "unassigned" ? { project_id: null, unassigned: true } : { project_id: scope, unassigned: false }, families: [...families], kinds: [...kinds], trust: [...trust], states: [...states], query: query.trim(), page_size: pageSize };
  }
  async function load(request: ContextHubQuery, cursor?: string) {
    const controller = new AbortController(); active.current = controller; setLoadState("loading");
    setMessage(cursor ? t("contextHub.loadingNext") : t("contextHub.searching"));
    if (!cursor) { setFacets(null); setFacetLimited(false); }
    try {
      const pagePromise = queryContextHub({ ...request, ...(cursor ? { cursor } : {}) }, controller.signal);
      const facetsPromise = cursor ? null : facetContextHub(request, controller.signal);
      const next = await pagePromise; setPage(next);
      if (facetsPromise) {
        try { setFacets(await facetsPromise); }
        catch (error) { if (error instanceof ContextFacetLimitError) setFacetLimited(true); else throw error; }
      }
      setLoadState("ready"); setMessage(next.groups.some((group) => group.items.length) ? t("contextHub.resultsLoaded") : t("contextHub.noMatch"));
    } catch { if (!controller.signal.aborted) { setLoadState("error"); setMessage(t("contextHub.loadFailed")); } }
    finally { if (active.current === controller) active.current = null; }
  }
  function submit(event: FormEvent) {
    event.preventDefault(); const next = snapshot();
    if (!next) { setMessage(scope ? t("contextHub.selectFamily") : t("contextHub.selectScopeError")); return; }
    if (new TextEncoder().encode(next.query).length > 768) { setMessage(t("contextHub.queryTooLong")); return; }
    const selected = new Set(next.families);
    const kindFamily: Record<ContextKind, ContextFamily> = { source_chunk: "local_source", repository: "github", issue: "github", pull_request: "github", calendar_event: "google_calendar" };
    const eligible = next.families.filter((family) =>
      (!next.kinds.length || next.kinds.some((kind) => kindFamily[kind] === family)) &&
      (!next.trust.length || next.trust.some((value) => value === "local_audited" ? family === "local_source" : family !== "local_source")) &&
      (!next.states.length || next.states.some((value) => value === "extracted" ? family === "local_source" : value === "deleted" ? family === "github" : family !== "local_source")),
    );
    if (!eligible.length || next.kinds.some((kind) => !selected.has(kindFamily[kind]))) { setMessage(t("contextHub.incompatible")); return; }
    setApplied(next); void load(next);
  }
  async function openDetail(item: ContextHubItem, button: HTMLButtonElement) {
    if (!applied) return;
    returnFocus.current = button; setDetail(null); setDetailState("loading");
    const controller = new AbortController(); active.current = controller;
    try { setDetail(await detailContextHub({ scope: applied.scope, family: item.family, reopen_id: item.reopen_id }, controller.signal)); setDetailState("ready"); }
    catch { if (!controller.signal.aborted) setDetailState("error"); }
  }
  function closeDetail() { setDetail(null); setDetailState("idle"); returnFocus.current?.focus(); }
  const scopeLabel = applied?.scope.unassigned ? t("contextHub.explicitUnassigned") : projects.find((project) => project.id === applied?.scope.project_id)?.name ?? t("contextHub.selectedProject");

  return <>
    <header className="page-header"><p className="eyebrow">{t("contextHub.eyebrow")}</p><h1>{t("contextHub.title")}</h1><p>{t("contextHub.description")}</p></header>
    <section className="panel context-controls" aria-labelledby="hub-search"><h2 id="hub-search">{t("contextHub.search")}</h2><form onSubmit={submit}>
      <label htmlFor="hub-scope">{t("contextHub.exactScope")}</label><select id="hub-scope" value={scope} disabled={projectsState === "loading"} onChange={(event) => { invalidate(); setScope(event.target.value); }}><option value="">{t("contextHub.selectScope")}</option><option value="unassigned">{t("contextHub.explicitUnassigned")}</option>{projects.map((project) => <option dir="auto" key={project.id} value={project.id}>{project.name}</option>)}</select>
      {projectsState === "loading" && <p role="status">{t("contextHub.loadingProjects")}</p>}{projectsState === "error" && <p role="alert">{t("contextHub.projectsFailed")}</p>}
      <label htmlFor="hub-query">{t("contextHub.textQuery")} <span>{t("contextHub.optional256")}</span></label><input dir="auto" id="hub-query" maxLength={256} value={query} onChange={(event) => { invalidate(); setQuery(event.target.value); }} />
      <fieldset><legend>{t("contextHub.families")}</legend>{FAMILIES.map((value) => <label key={value}><input type="checkbox" checked={families.includes(value)} onChange={() => toggle(value, families, setFamilies)} />{display(value)}</label>)}</fieldset>
      <fieldset><legend>{t("contextHub.kinds")} <span>{t("contextHub.optional")}</span></legend>{KINDS.map((value) => <label key={value}><input type="checkbox" checked={kinds.includes(value)} onChange={() => toggle(value, kinds, setKinds)} />{display(value)}</label>)}</fieldset>
      <fieldset><legend>{t("contextHub.trust")} <span>{t("contextHub.optional")}</span></legend>{TRUST.map((value) => <label key={value}><input type="checkbox" checked={trust.includes(value)} onChange={() => toggle(value, trust, setTrust)} />{display(value)}</label>)}</fieldset>
      <fieldset><legend>{t("contextHub.nativeState")} <span>{t("contextHub.optional")}</span></legend>{STATES.map((value) => <label key={value}><input type="checkbox" checked={states.includes(value)} onChange={() => toggle(value, states, setStates)} />{display(value)}</label>)}</fieldset>
      <label htmlFor="hub-size">{t("contextHub.resultsPerFamily")}</label><select id="hub-size" value={pageSize} onChange={(event) => { invalidate(); setPageSize(Number(event.target.value)); }}>{[10, 20, 50].map((value) => <option key={value} value={value}>{formatNumber(value, language)}</option>)}</select>
      <button type="submit" disabled={loadState === "loading"}>{t("contextHub.search")}</button>
    </form></section>
    <p className="hub-status" role={loadState === "error" ? "alert" : "status"} aria-live="polite">{message}</p>
    {applied && <section className="panel context-results" aria-labelledby="hub-results" aria-busy={loadState === "loading"}><h2 id="hub-results">{t("contextHub.results")}</h2><p><strong>{t("contextHub.appliedScope")}</strong> <BidiText>{scopeLabel}</BidiText></p>
      {page && FAMILIES.map((family) => { const group = page.groups.find((value) => value.family === family); if (!group) return null; return <section className="context-group" key={family} aria-labelledby={`group-${family}`}><h3 id={`group-${family}`}>{display(family)}</h3><p>{provenance(family)}</p>{group.items.length === 0 ? <p>{t("contextHub.noFamilyResults")}</p> : <ul className="context-list">{group.items.map((item, index) => <li key={`${item.family}-${index}`}><article><h4><BidiText className="hostile-text">{item.title}</BidiText></h4><p><BidiText className="hostile-text">{item.text}</BidiText></p><Disclosure item={item} scopeLabel={scopeLabel} /><button type="button" onClick={(event) => void openDetail(item, event.currentTarget)}>{t("contextHub.openDetail", { kind: display(item.kind) })}</button></article></li>)}</ul>}</section>; })}
      {page?.next_cursor && <button type="button" onClick={() => void load(applied, page.next_cursor!)} disabled={loadState === "loading"}>{t("contextHub.loadNext")}</button>}
    </section>}
    {applied && <section className="panel" aria-labelledby="facet-heading"><h2 id="facet-heading">{t("contextHub.facetCounts")}</h2>{facetLimited && <p>{t("contextHub.countsUnavailable")}</p>}{facets && <><p>{t("contextHub.observedAt")} <time dateTime={facets.observed_at}>{formatDateTime(facets.observed_at, language)}</time></p>{([[t("contextHub.family"), facets.families], [t("contextHub.kind"), facets.kinds], [t("contextHub.trust"), facets.trust], [t("contextHub.state"), facets.states]] as const).map(([name, buckets]) => <div key={name}><h3>{name}</h3><dl className="count-grid">{buckets.map((bucket) => <div key={bucket.value}><dt>{display(bucket.value)}</dt><dd><TechnicalText>{formatNumber(bucket.count, language)}</TechnicalText></dd></div>)}</dl></div>)}</>}</section>}
    {detailState !== "idle" && <section className="panel context-detail" aria-labelledby="detail-heading" aria-busy={detailState === "loading"}><h2 id="detail-heading">{t("contextHub.exactDetail")}</h2>{detailState === "loading" && <p role="status">{t("contextHub.loadingDetail")}</p>}{detailState === "error" && <p role="alert">{t("contextHub.detailFailed")}</p>}{detail && <><h3><BidiText className="hostile-text">{detail.title}</BidiText></h3><p><BidiText className="hostile-text">{detail.text}</BidiText></p><Disclosure item={detail} scopeLabel={scopeLabel} /></>}<button ref={closeRef} type="button" onClick={closeDetail}>{t("contextHub.closeDetail")}</button></section>}
  </>;
}

function Disclosure({ item, scopeLabel }: { item: ContextHubItem; scopeLabel: string }) {
  const { t, display, provenance } = useContextText();
  return <dl className="context-disclosure"><div><dt>{t("contextHub.family")}</dt><dd>{display(item.family)}</dd></div><div><dt>{t("contextHub.kind")}</dt><dd>{display(item.kind)}</dd></div><div><dt>{t("contextHub.trust")}</dt><dd>{display(item.trust)}</dd></div><div><dt>{t("contextHub.nativeState")}</dt><dd>{display(item.state)}</dd></div><div><dt>{t("contextHub.exactScope")}</dt><dd><BidiText>{scopeLabel}</BidiText></dd></div><div><dt>{t("contextHub.provenance")}</dt><dd>{provenance(item.family)}</dd></div></dl>;
}
