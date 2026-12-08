import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { createProject, getProject, isProjectId, listProjects, ProjectNotFoundError, type ProjectRead } from "./api/client";
import { Dialog, PageHeader } from "./Workspace";

const PAGE_SIZE = 20;
type LoadState = "loading" | "ready" | "error";
const formatTimestamp = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export function Projects() {
  const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [offset, setOffset] = useState(0), [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false), [name, setName] = useState(""), [description, setDescription] = useState("");
  const [nameError, setNameError] = useState(""), [submitError, setSubmitError] = useState(""), [submitting, setSubmitting] = useState(false);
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
    setCreating(false); setSubmitError("");
    requestAnimationFrame(() => createButton.current?.focus());
  }, [submitting]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (submitting) return;
    const trimmedName = name.trim();
    if (trimmedName.length < 1 || trimmedName.length > 200) {
      setNameError(trimmedName.length < 1 ? "Enter a project name." : "Use 200 characters or fewer."); nameRef.current?.focus(); return;
    }
    setNameError(""); setSubmitError(""); setSubmitting(true);
    const controller = new AbortController(); submitController.current = controller;
    try {
      const project = await createProject({ name: trimmedName, description: description.trim() || null }, controller.signal);
      navigate(`/projects/${project.id}`);
    } catch { if (!controller.signal.aborted) { setSubmitError("The project could not be created. Try again."); setSubmitting(false); } }
    finally { if (submitController.current === controller) submitController.current = null; }
  }

  return <>
    <PageHeader eyebrow="Workspace" title="Projects" description="Open an existing workspace or create a focused one." actions={<button ref={createButton} type="button" onClick={() => setCreating(true)}>New project</button>} />
    <section className="panel workspace-panel" aria-labelledby="project-list-heading" aria-busy={state === "loading"}>
      <div className="section-heading"><h2 id="project-list-heading">Your projects</h2><span className="result-count">Page {offset / PAGE_SIZE + 1}</span></div>
      <div aria-live="polite">
        {state === "loading" && <p>Loading projects…</p>}
        {state === "error" && <div className="empty-state"><p>Projects could not be loaded.</p><button type="button" onClick={retry}>Retry</button></div>}
        {state === "ready" && projects.length === 0 && <div className="empty-state"><p>No projects found.</p><button type="button" onClick={() => setCreating(true)}>Create your first project</button></div>}
        {state === "ready" && projects.length > 0 && <ul className="project-browser-grid">{projects.map(project => <li key={project.id}><Link to={`/projects/${project.id}`} title={project.name} aria-label={project.name}><strong dir="auto">{project.name}</strong>{project.description && <p dir="auto" title={project.description}>{project.description}</p>}<span>Open project</span></Link></li>)}</ul>}
      </div>
      {state === "ready" && <nav className="pagination" aria-label="Project pages"><button className="secondary" type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>Previous</button><button className="secondary" type="button" disabled={projects.length < PAGE_SIZE} onClick={() => setOffset(offset + PAGE_SIZE)}>Next</button></nav>}
    </section>
    {creating && <Dialog title="New project" labelledBy="create-project-heading" close={closeCreate}><form onSubmit={submit} noValidate>
      <label htmlFor="project-name">Name</label><input ref={nameRef} id="project-name" value={name} maxLength={201} aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "project-name-error" : undefined} onChange={event => setName(event.target.value)} disabled={submitting} />
      {nameError && <p id="project-name-error" className="field-error" role="alert">{nameError}</p>}
      <label htmlFor="project-description">Description <span>(optional)</span></label><textarea id="project-description" value={description} onChange={event => setDescription(event.target.value)} disabled={submitting} />
      {submitError && <p className="field-error" role="alert">{submitError}</p>}
      <div className="button-row"><button type="submit" disabled={submitting}>{submitting ? "Creating…" : "Create project"}</button><button className="secondary" type="button" onClick={closeCreate} disabled={submitting}>Cancel</button></div>
    </form></Dialog>}
  </>;
}

export function ProjectDetail() {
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
    <PageHeader eyebrow="Project detail" title={state === "ready" && project ? project.name : "Project"} />
    <section className="panel" aria-live="polite" aria-busy={state === "loading"}>
      {state === "loading" && <p>Loading project…</p>}
      {state === "invalid" && <><h2>Invalid project address</h2><p>The project identifier is malformed.</p></>}
      {state === "missing" && <><h2>Project not found</h2><p>The requested project does not exist.</p></>}
      {state === "error" && <><h2>Project unavailable</h2><p>The project could not be loaded.</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry</button></>}
      {state === "ready" && project && <><p className="detail-lead" dir="auto">{project.description ?? "No description"}</p><details className="advanced-disclosure"><summary>Project metadata</summary><dl className="detail-list"><div><dt>ID</dt><dd>{project.id}</dd></div><div><dt>Created</dt><dd>{formatTimestamp(project.created_at)}</dd></div><div><dt>Updated</dt><dd>{formatTimestamp(project.updated_at)}</dd></div></dl></details></>}
      <Link className="back-link" to="/projects">Back to projects</Link>
    </section>
  </>;
}
