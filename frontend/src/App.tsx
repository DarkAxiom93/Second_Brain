import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from "react-router";

import { AgentRunDetail, AgentRuns } from "./Agents";
import { getHealth, getReadiness, listAutomationNotifications, listMemoryProposals, listProjects, queryCaptures, type AutomationNotification, type CaptureItem, type MemoryProposal, type ProjectRead } from "./api/client";
import { Answers } from "./Answers";
import { AutomationCreate, AutomationDetail, Automations, NotificationInbox } from "./Automations";
import { CaptureInbox, CaptureLauncher } from "./Capture";
import { ContextHub } from "./ContextHub";
import { DocumentIngestion, SourceDocumentDetail } from "./Documents";
import { CalendarContext, CalendarContextDetail, ConnectorScheduleControls, ExternalContext, ExternalContextDetail } from "./ExternalContext";
import { Memories, MemoryDetail } from "./Memories";
import { ProposalDetail, Proposals } from "./Proposals";
import { ProjectDetail, Projects } from "./Projects";
import { Search } from "./Search";
import { Settings } from "./Settings";
import { SourceDetail, Sources } from "./Sources";

type IconName = "home" | "inbox" | "knowledge" | "projects" | "search" | "tools" | "settings" | "menu" | "moon" | "sun" | "command" | "chevron";

function Icon({ name }: { name: IconName }) {
  return <span className="icon" data-icon={name} aria-hidden="true" />;
}

const groups = [
  { path: "/", label: "Home", icon: "home", items: [] },
  { path: "/inbox", label: "Inbox", icon: "inbox", items: [{ path: "/notifications", label: "Notifications" }] },
  { path: "/context-hub", label: "Knowledge", icon: "knowledge", items: [{ path: "/sources", label: "Sources" }, { path: "/memories", label: "Memories" }, { path: "/proposals", label: "Proposals" }] },
  { path: "/projects", label: "Projects", icon: "projects", items: [] },
  { path: "/search", label: "Search & Ask", icon: "search", items: [{ path: "/answers", label: "Ask" }] },
  { path: "/agents", label: "Tools", icon: "tools", items: [{ path: "/automations", label: "Automations" }, { path: "/external-context", label: "External context" }] },
  { path: "/settings", label: "Settings", icon: "settings", items: [] },
] as const satisfies ReadonlyArray<{ path: string; label: string; icon: IconName; items: ReadonlyArray<{ path: string; label: string }> }>;

const commands = groups.flatMap((group) => [
  { path: group.path, label: group.label, icon: group.icon },
  ...group.items.map((item) => ({ ...item, icon: group.icon })),
]);
type LoadState = "loading" | "ready" | "error";

function Home() {
  const [connection, setConnection] = useState<LoadState>("loading");
  const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [projectState, setProjectState] = useState<LoadState>("loading");
  const [context, setContext] = useState("unassigned");
  const [captures, setCaptures] = useState<CaptureItem[]>([]);
  const [captureState, setCaptureState] = useState<LoadState>("loading");
  const [proposals, setProposals] = useState<MemoryProposal[]>([]);
  const [proposalState, setProposalState] = useState<LoadState>("ready");
  const [notifications, setNotifications] = useState<AutomationNotification[]>([]);
  const [notificationState, setNotificationState] = useState<LoadState>("loading");
  const [attempt, setAttempt] = useState(0);
  const previewGeneration = useRef(0);
  const retry = useCallback(() => {
    setConnection("loading");
    setProjectState("loading");
    setNotificationState("loading");
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getHealth(controller.signal), getReadiness(controller.signal)])
      .then(() => setConnection("ready"))
      .catch(() => { if (!controller.signal.aborted) setConnection("error"); });
    listProjects(100, 0, controller.signal)
      .then((value) => { setProjects(value); setProjectState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setProjectState("error"); });
    listAutomationNotifications(true, controller.signal)
      .then((value) => { setNotifications(value.slice(0, 3)); setNotificationState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setNotificationState("error"); });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const requestGeneration = ++previewGeneration.current; const controller = new AbortController();
    setCaptureState("loading");
    queryCaptures({ scope: context === "unassigned" ? { unassigned: true } : { project_id: context }, states: ["pending"], page_size: 3 }, controller.signal)
      .then((page) => { if (requestGeneration === previewGeneration.current) { setCaptures(page.items); setCaptureState("ready"); } })
      .catch(() => { if (!controller.signal.aborted && requestGeneration === previewGeneration.current) setCaptureState("error"); });
    if (context === "unassigned") { setProposals([]); setProposalState("ready"); }
    else {
      setProposalState("loading");
      listMemoryProposals("pending", context, 3, 0, controller.signal)
        .then((value) => { if (requestGeneration === previewGeneration.current) { setProposals(value); setProposalState("ready"); } })
        .catch(() => { if (!controller.signal.aborted && requestGeneration === previewGeneration.current) setProposalState("error"); });
    }
    return () => { controller.abort(); if (requestGeneration === previewGeneration.current) previewGeneration.current += 1; };
  }, [context, attempt]);

  return <div className="home">
    <header className="page-header home__header">
      <p className="eyebrow">Your workspace</p><h1>Good to see you.</h1>
      <p>Capture what matters, then turn it into useful knowledge.</p>
    </header>
    <section className="home-context" aria-labelledby="home-context-heading">
      <div><h2 id="home-context-heading">Workspace context</h2><p>Choose one exact context for Capture and review previews.</p></div>
      <label htmlFor="home-context">Project or Unassigned</label><select id="home-context" value={context} onChange={(event) => setContext(event.target.value)}><option value="unassigned">Unassigned</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
    </section>
    <section className="home-actions" aria-label="Start here">
      <CaptureLauncher />
      <Link className="action-card" to="/sources"><Icon name="knowledge" /><span><strong>Add document</strong><small>Bring material into your library</small></span></Link>
      <Link className="action-card" to="/projects"><Icon name="projects" /><span><strong>Create project</strong><small>Organize a focused body of work</small></span></Link>
      <Link className="action-card" to="/context-hub"><Icon name="knowledge" /><span><strong>Review knowledge</strong><small>Explore all available context</small></span></Link>
    </section>
    <section className="search-launcher" aria-labelledby="search-launcher-title">
      <Icon name="search" />
      <div><h2 id="search-launcher-title">Search & Ask</h2><p>Find reviewed memories or ask an evidence-backed question.</p></div>
      <div className="actions"><Link className="button-link" to="/search">Search knowledge</Link><Link className="button-link secondary" to="/answers">Ask a question</Link></div>
    </section>
    <div className="home-preview-grid">
      <section className="panel home-panel" aria-labelledby="pending-captures-heading"><div className="section-heading"><div><p className="eyebrow">Exact context</p><h2 id="pending-captures-heading">Pending captures</h2></div><Link to="/inbox">Open inbox</Link></div>
        {captureState === "loading" && <p>Loading captures…</p>}{captureState === "error" && <p className="empty-state">Captures are unavailable for this context.</p>}{captureState === "ready" && captures.length === 0 && <p className="empty-state">No pending captures in this context.</p>}{captureState === "ready" && captures.length > 0 && <ul className="home-preview-list">{captures.map((item) => <li key={item.id}><span className="hostile-text" dir="auto">{item.content}</span></li>)}</ul>}
      </section>
      <section className="panel home-panel" aria-labelledby="pending-proposals-heading"><div className="section-heading"><div><p className="eyebrow">Knowledge review</p><h2 id="pending-proposals-heading">Pending proposals</h2></div><Link to="/proposals">Review</Link></div>
        {context === "unassigned" && <p className="empty-state">Choose a Project to preview proposals without using unrestricted scope.</p>}{context !== "unassigned" && proposalState === "loading" && <p>Loading proposals…</p>}{context !== "unassigned" && proposalState === "error" && <p className="empty-state">Proposals are unavailable for this Project.</p>}{context !== "unassigned" && proposalState === "ready" && proposals.length === 0 && <p className="empty-state">No pending proposals on this loaded page.</p>}{context !== "unassigned" && proposalState === "ready" && proposals.length > 0 && <ul className="home-preview-list">{proposals.map((proposal) => <li key={proposal.id}><Link to={`/proposals/${proposal.id}`} dir="auto">{proposal.title?.trim() || proposal.content}</Link></li>)}</ul>}
      </section>
      <section className="panel home-panel" aria-labelledby="notifications-heading"><div className="section-heading"><div><p className="eyebrow">Local notices</p><h2 id="notifications-heading">Notifications</h2></div><Link to="/notifications">Open inbox</Link></div>
        {notificationState === "loading" && <p>Loading notifications…</p>}{notificationState === "error" && <p className="empty-state">Notifications are unavailable.</p>}{notificationState === "ready" && notifications.length === 0 && <p className="empty-state">No unread notifications.</p>}{notificationState === "ready" && notifications.length > 0 && <ul className="home-preview-list">{notifications.map((item) => <li key={item.id}><strong dir="auto">{item.title}</strong><small>{item.severity}</small></li>)}</ul>}
      </section>
    </div>
    <section className="panel home-panel" aria-labelledby="recent-projects">
      <div className="section-heading"><div><p className="eyebrow">Continue working</p><h2 id="recent-projects">Projects</h2></div><Link to="/projects">View all</Link></div>
      {projectState === "loading" && <div className="skeleton-grid" aria-label="Loading projects"><span /><span /><span /><span /></div>}
      {projectState === "error" && <p className="empty-state">Projects are unavailable right now.</p>}
      {projectState === "ready" && projects.length === 0 && <div className="empty-state"><p>No projects yet.</p><Link to="/projects">Create your first project</Link></div>}
      {projectState === "ready" && projects.length > 0 && <ul className="project-card-grid">{projects.slice(0, 4).map((project) => <li key={project.id}><Link to={`/projects/${project.id}`} title={project.name}><strong dir="auto">{project.name}</strong>{project.description?.trim() && <small dir="auto" title={project.description}>{project.description}</small>}</Link></li>)}</ul>}
    </section>
    <section className={`service-strip connection--${connection}`} aria-live="polite">
      <span className="connection__dot" aria-hidden="true" /><strong>Local services</strong>
      <span>{connection === "loading" ? "Checking local services…" : connection === "ready" ? "Local services are ready" : "Unable to confirm local services"}</span>
      {connection === "ready" && <><span className="sr-only">Healthy</span><span className="sr-only">Ready</span></>}
      {connection === "error" && <button className="text-button" type="button" onClick={retry}>Retry</button>}
      <Link to="/settings">Details</Link>
    </section>
  </div>;
}

function CommandPalette({ close }: { close: () => void }) {
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const visible = commands.filter((command) => command.label.toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => input.current?.focus(), []);

  function handleKeys(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") { event.stopPropagation(); close(); return; }
    if (event.key !== "Tab") return;
    const focusable = Array.from(dialog.current?.querySelectorAll<HTMLElement>("input, button:not([disabled])") ?? []);
    if (!focusable.length) return;
    if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1)?.focus(); }
    else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0].focus(); }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section ref={dialog} className="command-palette" role="dialog" aria-modal="true" aria-labelledby="command-title" onKeyDown={handleKeys}>
      <h2 id="command-title" className="sr-only">Command palette</h2>
      <div className="command-search"><Icon name="search" /><input ref={input} aria-label="Search commands" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Where do you want to go?" /></div>
      <p className="command-hint">Navigate to</p>
      <ul>{visible.map((command) => <li key={command.path}><button type="button" onClick={() => { navigate(command.path); close(); }}><Icon name={command.icon} /><span>{command.label}</span><small>Open workspace</small></button></li>)}</ul>
      {!visible.length && <p className="empty-state">No matching destinations.</p>}
      <footer><span><kbd>Esc</kbd> close</span><span>Navigation only — nothing runs automatically</span></footer>
    </section>
  </div>;
}

function NotFound() {
  return <header className="page-header"><p className="eyebrow">404</p><h1>Page not found</h1><p>The requested local page does not exist.</p><Link className="button-link" to="/">Return home</Link></header>;
}

function isPathInGroup(pathname: string, group: (typeof groups)[number]) {
  return [group.path, ...group.items.map((item) => item.path)].some((path) => isPathMatch(pathname, path));
}

function isPathMatch(pathname: string, path: string) {
  if (path === "/") return pathname === "/";
  if (path === "/sources" && pathname.startsWith("/source-documents/")) return true;
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function App() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set(groups.filter((group) => group.items.length).map((group) => group.path)));
  const [dark, setDark] = useState(() => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false);
  const paletteTrigger = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const navigationId = useId();

  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  useEffect(() => setMobileOpen(false), [location.pathname]);
  useEffect(() => {
    const active = groups.find((group) => isPathInGroup(location.pathname, group));
    if (active?.items.length) setExpandedGroups((current) => new Set(current).add(active.path));
  }, [location.pathname]);
  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setPalette((value) => !value); }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  function closePalette() { setPalette(false); window.setTimeout(() => paletteTrigger.current?.focus(), 0); }
  function toggleGroup(path: string) {
    setExpandedGroups((current) => { const next = new Set(current); if (next.has(path)) next.delete(path); else next.add(path); return next; });
  }

  return <div className={`app-shell${collapsed ? " app-shell--collapsed" : ""}${mobileOpen ? " app-shell--mobile-open" : ""}`}>
    <aside className="sidebar">
      <div className="sidebar__top">
        <Link className="brand" to="/" aria-label="Second Brain home"><span className="brand__mark">S</span><span className="brand__text">Second Brain</span></Link>
        <button className="icon-button collapse-button tooltip" type="button" aria-label={collapsed ? "Expand navigation" : "Collapse navigation"} data-tooltip={collapsed ? "Expand navigation" : "Collapse navigation"} onClick={() => setCollapsed((value) => !value)}><Icon name="menu" /></button>
      </div>
      <nav id={navigationId} aria-label="Primary navigation"><ul>{groups.map((group) => {
        const active = isPathInGroup(location.pathname, group);
        const expanded = active || expandedGroups.has(group.path);
        const child = group.items.find((item) => isPathMatch(location.pathname, item.path));
        const compactLabel = child ? `${group.label}: ${child.label}` : group.label;
        return <li className={`nav-group${active ? " nav-group--active" : ""}`} key={group.path}>
          <div className="nav-group__row">
            <NavLink
              end={group.path === "/"}
              to={group.path}
              aria-label={collapsed ? compactLabel : undefined}
              className={({ isActive }) => `${collapsed ? "tooltip " : ""}${active || isActive ? "active" : ""}`.trim()}
              data-tooltip={collapsed ? compactLabel : undefined}
            ><Icon name={group.icon} /><span>{group.label}</span></NavLink>
            {!!group.items.length && !collapsed && <button className="nav-group__toggle" type="button" aria-label={`${expanded ? "Collapse" : "Expand"} ${group.label}`} aria-expanded={expanded} onClick={() => toggleGroup(group.path)}><Icon name="chevron" /></button>}
          </div>
          {!!group.items.length && expanded && <ul className="nav-sublist">{group.items.map((item) => <li key={item.path}><NavLink to={item.path}>{item.label}</NavLink></li>)}</ul>}
        </li>;
      })}</ul></nav>
      <div className="sidebar__footer">
        <CaptureLauncher />
        <button ref={paletteTrigger} className={`command-trigger${collapsed ? " tooltip" : ""}`} type="button" aria-label={collapsed ? "Quick switch" : undefined} data-tooltip={collapsed ? "Quick switch (Ctrl+K)" : undefined} aria-keyshortcuts="Control+K" onClick={() => setPalette(true)}><Icon name="command" /><span>Quick switch</span><kbd>Ctrl K</kbd></button>
        <button className={`theme-toggle${collapsed ? " tooltip" : ""}`} type="button" aria-label={dark ? "Use light theme" : "Use dark theme"} data-tooltip={collapsed ? (dark ? "Use light theme" : "Use dark theme") : undefined} onClick={() => setDark((value) => !value)}><Icon name={dark ? "sun" : "moon"} /><span>{dark ? "Use light theme" : "Use dark theme"}</span></button>
        <p className="sidebar__note"><span className="connection__dot" /> Local-first workspace</p>
      </div>
    </aside>
    <button className="mobile-menu" type="button" aria-label="Open navigation" aria-controls={navigationId} aria-expanded={mobileOpen} onClick={() => setMobileOpen((value) => !value)}><Icon name="menu" /></button>
    {mobileOpen && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <main className="main-content"><Routes>
      <Route path="/" element={<Home />} /><Route path="/projects" element={<Projects />} /><Route path="/projects/:projectId" element={<ProjectDetail />} />
      <Route path="/sources" element={<Sources />} /><Route path="/sources/:sourceId" element={<SourceDetail />} /><Route path="/sources/:sourceId/ingest" element={<DocumentIngestion />} /><Route path="/source-documents/:documentId" element={<SourceDocumentDetail />} />
      <Route path="/proposals" element={<Proposals />} /><Route path="/proposals/:proposalId" element={<ProposalDetail />} /><Route path="/memories" element={<Memories />} /><Route path="/memories/:memoryId" element={<MemoryDetail />} />
      <Route path="/search" element={<Search />} /><Route path="/answers" element={<Answers />} /><Route path="/agents" element={<AgentRuns />} /><Route path="/agents/:runId" element={<AgentRunDetail />} />
      <Route path="/automations" element={<Automations />} /><Route path="/automations/new" element={<AutomationCreate />} /><Route path="/automations/:automationId" element={<AutomationDetail />} /><Route path="/notifications" element={<NotificationInbox />} />
      <Route path="/external-context" element={<><ExternalContext /><CalendarContext /><ConnectorScheduleControls /></>} /><Route path="/external-context/calendar/:itemId" element={<CalendarContextDetail />} /><Route path="/external-context/:accountId/:itemId" element={<ExternalContextDetail />} />
      <Route path="/context-hub" element={<ContextHub />} /><Route path="/inbox" element={<CaptureInbox />} /><Route path="/settings" element={<Settings dark={dark} onToggleTheme={() => setDark((value) => !value)} />} /><Route path="*" element={<NotFound />} />
    </Routes></main>
    {palette && <CommandPalette close={closePalette} />}
  </div>;
}
