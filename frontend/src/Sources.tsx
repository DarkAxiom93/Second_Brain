import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";

import {
  createSource, getSource, isSourceId, listSourceDocuments, listSourceMemories, listSources,
  SourceNotFoundError, type LinkedMemoryRead, type SourceDocumentRead, type SourceRead,
} from "./api/client";
import { Dialog, PageHeader } from "./Workspace";
import { BidiText, TechnicalText } from "./i18n/BidiText";
import { formatDateTime, formatNumber } from "./i18n/format";
import { activeLanguage } from "./i18n";

const PAGE_SIZE = 20;
type LoadState = "loading" | "ready" | "error";
type SourceField = "sourceType" | "name" | "reference" | "checksum";
type SourceValidationError = "typeRequired" | "typeTooLong" | "nameRequired" | "nameTooLong" | "checksumTooLong";

export function Sources() {
  const { t } = useTranslation();
  const [sources, setSources] = useState<SourceRead[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [sourceType, setSourceType] = useState("");
  const [name, setName] = useState("");
  const [reference, setReference] = useState("");
  const [checksum, setChecksum] = useState("");
  const [errors, setErrors] = useState<Partial<Record<SourceField, SourceValidationError>>>({});
  const [submitError, setSubmitError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [creating, setCreating] = useState(false);
  const createButton = useRef<HTMLButtonElement>(null);
  const typeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const checksumRef = useRef<HTMLInputElement>(null);
  const submitController = useRef<AbortController | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    setState("loading");
    listSources(PAGE_SIZE, offset, controller.signal)
      .then((value) => { setSources(value); setState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [offset, attempt]);
  useEffect(() => () => submitController.current?.abort(), []);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const closeCreate = useCallback(() => { if (!submitting) { setCreating(false); setSubmitError(false); requestAnimationFrame(() => createButton.current?.focus()); } }, [submitting]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const typeValue = sourceType.trim();
    const nameValue = name.trim();
    const checksumValue = checksum.trim();
    const nextErrors: Partial<Record<SourceField, SourceValidationError>> = {};
    if (typeValue.length < 1 || typeValue.length > 50) nextErrors.sourceType = typeValue ? "typeTooLong" : "typeRequired";
    if (nameValue.length < 1 || nameValue.length > 255) nextErrors.name = nameValue ? "nameTooLong" : "nameRequired";
    if (checksumValue.length > 64) nextErrors.checksum = "checksumTooLong";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      if (nextErrors.sourceType) typeRef.current?.focus();
      else if (nextErrors.name) nameRef.current?.focus();
      else checksumRef.current?.focus();
      return;
    }
    setSubmitError(false);
    setSubmitting(true);
    const controller = new AbortController();
    submitController.current = controller;
    try {
      const source = await createSource({
        source_type: typeValue, name: nameValue,
        reference: reference.trim() || null, checksum: checksumValue || null,
      }, controller.signal);
      navigate(`/sources/${source.id}`);
    } catch {
      if (!controller.signal.aborted) {
        setSubmitError(true);
        setSubmitting(false);
      }
    } finally {
      if (submitController.current === controller) submitController.current = null;
    }
  }

  const field = (id: SourceField, label: string, value: string, setter: (value: string) => void, ref?: React.RefObject<HTMLInputElement | null>, optional = false) => (
    <><label htmlFor={id}>{label} {optional && <span>({t("sources.optional")})</span>}</label><input ref={ref} id={id} value={value} disabled={submitting} aria-invalid={Boolean(errors[id])} aria-describedby={errors[id] ? `${id}-error` : undefined} onChange={(event) => setter(event.target.value)} />{errors[id] && <p id={`${id}-error`} className="field-error" role="alert">{t(`sources.${errors[id]}`)}</p>}</>
  );

  return <>
    <PageHeader eyebrow={t("sources.eyebrow")} title={t("sources.title")} description={t("sources.description")} actions={<button ref={createButton} type="button" onClick={() => setCreating(true)}>{t("sources.newSource")}</button>} />
    <section className="panel workspace-panel" aria-labelledby="source-list-heading" aria-busy={state === "loading"}><div className="section-heading"><h2 id="source-list-heading">{t("sources.library")}</h2><span className="result-count">{t("sources.page", { page: formatNumber(offset / PAGE_SIZE + 1, activeLanguage()) })}</span></div><div aria-live="polite">
      {state === "loading" && <p>{t("sources.loading")}</p>}
      {state === "error" && <div className="empty-state"><p>{t("sources.loadFailed")}</p><button type="button" onClick={retry}>{t("sources.retry")}</button></div>}
      {state === "ready" && sources.length === 0 && <p className="empty-state">{t("sources.empty")}</p>}
      {state === "ready" && sources.length > 0 && <ul className="project-list compact-content-list">{sources.map((source) => <li key={source.id}><div className="content-row__main"><h3><Link to={`/sources/${source.id}`}><BidiText>{source.name}</BidiText></Link></h3></div><div className="content-row__meta"><TechnicalText>{source.source_type}</TechnicalText><TechnicalText>{formatDateTime(source.updated_at, activeLanguage())}</TechnicalText></div></li>)}</ul>}
    </div>{state === "ready" && <nav className="pagination" aria-label={t("sources.pages")}><button className="secondary" type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>{t("sources.previous")}</button><button className="secondary" type="button" disabled={sources.length < PAGE_SIZE} onClick={() => setOffset(offset + PAGE_SIZE)}>{t("sources.next")}</button></nav>}</section>
    {creating && <Dialog title={t("sources.newSource")} labelledBy="create-source-heading" close={closeCreate} initialFocusRef={typeRef}><form onSubmit={submit} noValidate>
      {field("sourceType", t("sources.sourceType"), sourceType, setSourceType, typeRef)}
      {field("name", t("sources.name"), name, setName, nameRef)}
      {field("reference", t("sources.reference"), reference, setReference, undefined, true)}
      {field("checksum", t("sources.checksum"), checksum, setChecksum, checksumRef, true)}
      {submitError && <p className="field-error" role="alert">{t("sources.createFailed")}</p>}
      <div className="button-row"><button type="submit" disabled={submitting}>{t(submitting ? "sources.creating" : "sources.create")}</button><button className="secondary" type="button" disabled={submitting} onClick={closeCreate}>{t("sources.cancel")}</button></div>
    </form></Dialog>}
  </>;
}

export function SourceDetail() {
  const { t } = useTranslation();
  const { sourceId = "" } = useParams();
  const [source, setSource] = useState<SourceRead | null>(null);
  const [memories, setMemories] = useState<LinkedMemoryRead[]>([]);
  const [documents, setDocuments] = useState<SourceDocumentRead[]>([]);
  const [documentOffset, setDocumentOffset] = useState(0);
  const [state, setState] = useState<LoadState | "missing" | "invalid">(isSourceId(sourceId) ? "loading" : "invalid");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!isSourceId(sourceId)) { setState("invalid"); return; }
    const controller = new AbortController();
    setState("loading");
    Promise.all([getSource(sourceId, controller.signal), listSourceMemories(sourceId, controller.signal), listSourceDocuments(sourceId, PAGE_SIZE, documentOffset, controller.signal)])
      .then(([value, links, page]) => { setSource(value); setMemories(links); setDocuments(page); setState("ready"); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setState(error instanceof SourceNotFoundError ? "missing" : "error"); });
    return () => controller.abort();
  }, [sourceId, attempt, documentOffset]);
  return <><header className="page-header"><p className="eyebrow">{t("sources.detailEyebrow")}</p><h1>{state === "ready" && source ? <BidiText>{source.name}</BidiText> : t("sources.detailFallback")}</h1></header><section className="panel" aria-live="polite" aria-busy={state === "loading"}>
    {state === "loading" && <p>{t("sources.detailLoading")}</p>}
    {state === "invalid" && <><h2>{t("sources.invalidTitle")}</h2><p>{t("sources.invalidDescription")}</p></>}
    {state === "missing" && <><h2>{t("sources.missingTitle")}</h2><p>{t("sources.missingDescription")}</p></>}
    {state === "error" && <><h2>{t("sources.unavailableTitle")}</h2><p>{t("sources.unavailableDescription")}</p><button type="button" onClick={() => setAttempt((value) => value + 1)}>{t("sources.retry")}</button></>}
    {state === "ready" && source && <><dl className="detail-list"><div><dt>{t("sources.id")}</dt><dd><TechnicalText>{source.id}</TechnicalText></dd></div><div><dt>{t("sources.name")}</dt><dd><BidiText>{source.name}</BidiText></dd></div><div><dt>{t("sources.sourceType")}</dt><dd><TechnicalText>{source.source_type}</TechnicalText></dd></div><div><dt>{t("sources.reference")}</dt><dd>{source.reference ? <TechnicalText>{source.reference}</TechnicalText> : t("sources.noReference")}</dd></div><div><dt>{t("sources.checksum")}</dt><dd>{source.checksum ? <TechnicalText>{source.checksum}</TechnicalText> : t("sources.noChecksum")}</dd></div><div><dt>{t("sources.created")}</dt><dd><TechnicalText>{formatDateTime(source.created_at, activeLanguage())}</TechnicalText></dd></div><div><dt>{t("sources.updated")}</dt><dd><TechnicalText>{formatDateTime(source.updated_at, activeLanguage())}</TechnicalText></dd></div></dl><Link className="action-link" to={`/sources/${source.id}/ingest`}>{t("sources.ingestDocument")}</Link><section aria-labelledby="documents-heading"><h2 id="documents-heading">{t("sources.documents")}</h2>{documents.length === 0 ? <p>{t("sources.noDocuments")}</p> : <ul className="project-list">{documents.map((document) => <li key={document.id}><Link to={`/source-documents/${document.id}`}>{document.original_filename ? <BidiText>{document.original_filename}</BidiText> : <>{t("sources.documentFallback")} <TechnicalText>{document.id}</TechnicalText></>}</Link><p><TechnicalText>{document.media_type}</TechnicalText> <span aria-hidden="true">·</span> <TechnicalText>{document.ingestion_status}</TechnicalText> <span aria-hidden="true">·</span> <TechnicalText>{String(document.chunk_count)}</TechnicalText> {t("sources.chunks")}</p></li>)}</ul>}<nav className="pagination" aria-label={t("sources.documentPages")}><button type="button" disabled={documentOffset === 0} onClick={() => setDocumentOffset(Math.max(0, documentOffset - PAGE_SIZE))}>{t("sources.previous")}</button><span>{t("sources.page", { page: formatNumber(documentOffset / PAGE_SIZE + 1, activeLanguage()) })}</span><button type="button" disabled={documents.length < PAGE_SIZE} onClick={() => setDocumentOffset(documentOffset + PAGE_SIZE)}>{t("sources.next")}</button></nav></section><section aria-labelledby="linked-memories-heading"><h2 id="linked-memories-heading">{t("sources.linkedMemories")}</h2>{memories.length === 0 ? <p>{t("sources.noLinkedMemories")}</p> : <ul className="relationship-list">{memories.map((memory) => <li key={memory.link_id}>{memory.title ? <BidiText>{memory.title}</BidiText> : <>{t("sources.memoryFallback")} <TechnicalText>{memory.memory_id}</TechnicalText></>} {memory.source_location && <span>— <BidiText>{memory.source_location}</BidiText></span>}</li>)}</ul>}</section></>}
    <Link className="back-link" to="/sources">{t("sources.back")}</Link>
  </section></>;
}
