import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";

import { createProject, getProject, isProjectId, listProjects, ProjectNotFoundError, type ProjectRead } from "./api/client";
import { Dialog, PageHeader } from "./Workspace";
import { BidiText, TechnicalText } from "./i18n/BidiText";
import { formatDateTime, formatNumber } from "./i18n/format";
import { activeLanguage } from "./i18n";

const PAGE_SIZE = 20;
type LoadState = "loading" | "ready" | "error";
type NameError = "required" | "tooLong" | null;

export function Projects() {
  const { t } = useTranslation();
  const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [offset, setOffset] = useState(0), [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false), [name, setName] = useState(""), [description, setDescription] = useState("");
  const [nameError, setNameError] = useState<NameError>(null), [submitError, setSubmitError] = useState(false), [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null), createButton = useRef<HTMLButtonElement>(null), submitController = useRef<AbortController | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController(); setState("loading");
    listProjects(PAGE_SIZE, offset, controller.signal).then(value => { setProjects(value); setState("ready"); }).catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [offset, attempt]);
  useEffect(() => () => submitController.current?.abort(), []);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  const closeCreate = useCallback(() => {
    if (submitting) return;
    setCreating(false); setSubmitError(false);
    requestAnimationFrame(() => createButton.current?.focus());
  }, [submitting]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (submitting) return;
    const trimmedName = name.trim();
    if (trimmedName.length < 1 || trimmedName.length > 200) {
      setNameError(trimmedName.length < 1 ? "required" : "tooLong"); nameRef.current?.focus(); return;
    }
    setNameError(null); setSubmitError(false); setSubmitting(true);
    const controller = new AbortController(); submitController.current = controller;
    try {
      const project = await createProject({ name: trimmedName, description: description.trim() || null }, controller.signal);
      navigate(`/projects/${project.id}`);
    } catch { if (!controller.signal.aborted) { setSubmitError(true); setSubmitting(false); } }
    finally { if (submitController.current === controller) submitController.current = null; }
  }

  return <>
    <PageHeader eyebrow={t("projects.eyebrow")} title={t("projects.title")} description={t("projects.description")} actions={<button ref={createButton} type="button" onClick={() => setCreating(true)}>{t("projects.newProject")}</button>} />
    <section className="panel workspace-panel" aria-labelledby="project-list-heading" aria-busy={state === "loading"}>
      <div className="section-heading"><h2 id="project-list-heading">{t("projects.listTitle")}</h2><span className="result-count">{t("projects.page", { page: formatNumber(offset / PAGE_SIZE + 1, activeLanguage()) })}</span></div>
      <div aria-live="polite">
        {state === "loading" && <p>{t("projects.loading")}</p>}
        {state === "error" && <div className="empty-state"><p>{t("projects.loadFailed")}</p><button type="button" onClick={retry}>{t("projects.retry")}</button></div>}
        {state === "ready" && projects.length === 0 && <div className="empty-state"><p>{t("projects.empty")}</p><button type="button" onClick={() => setCreating(true)}>{t("projects.createFirst")}</button></div>}
        {state === "ready" && projects.length > 0 && <ul className="project-browser-grid">{projects.map(project => <li key={project.id}><Link to={`/projects/${project.id}`} title={project.name} aria-label={project.name}><strong><BidiText>{project.name}</BidiText></strong>{project.description && <p title={project.description}><BidiText>{project.description}</BidiText></p>}<span>{t("projects.open")}</span></Link></li>)}</ul>}
      </div>
      {state === "ready" && <nav className="pagination" aria-label={t("projects.pages")}><button className="secondary" type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>{t("projects.previous")}</button><button className="secondary" type="button" disabled={projects.length < PAGE_SIZE} onClick={() => setOffset(offset + PAGE_SIZE)}>{t("projects.next")}</button></nav>}
    </section>
    {creating && <Dialog title={t("projects.newProject")} labelledBy="create-project-heading" close={closeCreate} initialFocusRef={nameRef}><form onSubmit={submit} noValidate>
      <label htmlFor="project-name">{t("projects.name")}</label><input ref={nameRef} id="project-name" value={name} maxLength={201} aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "project-name-error" : undefined} onChange={event => setName(event.target.value)} disabled={submitting} />
      {nameError && <p id="project-name-error" className="field-error" role="alert">{t(nameError === "required" ? "projects.nameRequired" : "projects.nameTooLong")}</p>}
      <label htmlFor="project-description">{t("projects.descriptionLabel")} <span>({t("projects.optional")})</span></label><textarea id="project-description" value={description} onChange={event => setDescription(event.target.value)} disabled={submitting} />
      {submitError && <p className="field-error" role="alert">{t("projects.createFailed")}</p>}
      <div className="button-row"><button type="submit" disabled={submitting}>{t(submitting ? "projects.creating" : "projects.create")}</button><button className="secondary" type="button" onClick={closeCreate} disabled={submitting}>{t("projects.cancel")}</button></div>
    </form></Dialog>}
  </>;
}

export function ProjectDetail() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const [project, setProject] = useState<ProjectRead | null>(null);
  const [state, setState] = useState<LoadState | "missing" | "invalid">(isProjectId(projectId) ? "loading" : "invalid");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!isProjectId(projectId)) { setState("invalid"); return; }
    const controller = new AbortController(); setState("loading");
    getProject(projectId, controller.signal).then(value => { setProject(value); setState("ready"); }).catch((error: unknown) => { if (!controller.signal.aborted) setState(error instanceof ProjectNotFoundError ? "missing" : "error"); });
    return () => controller.abort();
  }, [projectId, attempt]);
  return <>
    <PageHeader eyebrow={t("projects.detailEyebrow")} title={state === "ready" && project ? <BidiText>{project.name}</BidiText> : t("projects.detailFallback")} />
    <section className="panel" aria-live="polite" aria-busy={state === "loading"}>
      {state === "loading" && <p>{t("projects.detailLoading")}</p>}
      {state === "invalid" && <><h2>{t("projects.invalidTitle")}</h2><p>{t("projects.invalidDescription")}</p></>}
      {state === "missing" && <><h2>{t("projects.missingTitle")}</h2><p>{t("projects.missingDescription")}</p></>}
      {state === "error" && <><h2>{t("projects.unavailableTitle")}</h2><p>{t("projects.unavailableDescription")}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>{t("projects.retry")}</button></>}
      {state === "ready" && project && <><p className="detail-lead">{project.description ? <BidiText>{project.description}</BidiText> : t("projects.noDescription")}</p><details className="advanced-disclosure"><summary>{t("projects.metadata")}</summary><dl className="detail-list"><div><dt>{t("projects.id")}</dt><dd><TechnicalText>{project.id}</TechnicalText></dd></div><div><dt>{t("projects.created")}</dt><dd><TechnicalText>{formatDateTime(project.created_at, activeLanguage())}</TechnicalText></dd></div><div><dt>{t("projects.updated")}</dt><dd><TechnicalText>{formatDateTime(project.updated_at, activeLanguage())}</TechnicalText></dd></div></dl></details></>}
      <Link className="back-link" to="/projects">{t("projects.back")}</Link>
    </section>
  </>;
}
