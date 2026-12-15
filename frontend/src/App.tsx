import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";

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
import { BidiText, TechnicalText } from "./i18n/BidiText";

type IconName = "home" | "inbox" | "knowledge" | "projects" | "search" | "tools" | "settings" | "menu" | "moon" | "sun" | "command" | "chevron";

function Icon({ name }: { name: IconName }) {
  return <span className="icon" data-icon={name} aria-hidden="true" />;
}

const groups = [
  { path: "/", labelKey: "shell.home", icon: "home", items: [] },
  { path: "/inbox", labelKey: "shell.inbox", icon: "inbox", items: [{ path: "/notifications", labelKey: "shell.notifications" }] },
  { path: "/context-hub", labelKey: "shell.knowledge", icon: "knowledge", items: [{ path: "/sources", labelKey: "shell.sources" }, { path: "/memories", labelKey: "shell.memories" }, { path: "/proposals", labelKey: "shell.proposals" }] },
  { path: "/projects", labelKey: "shell.projects", icon: "projects", items: [] },
  { path: "/search", labelKey: "shell.searchAndAsk", icon: "search", items: [{ path: "/answers", labelKey: "shell.ask" }] },
  { path: "/agents", labelKey: "shell.tools", icon: "tools", items: [{ path: "/automations", labelKey: "shell.automations" }, { path: "/external-context", labelKey: "shell.externalContext" }] },
  { path: "/settings", labelKey: "shell.settings", icon: "settings", items: [] },
] as const;

const commands = groups.flatMap((group) => [
  { path: group.path, labelKey: group.labelKey, icon: group.icon },
  ...group.items.map((item) => ({ ...item, icon: group.icon })),
]);
type LoadState = "loading" | "ready" | "error";

function Home() {
  const { t } = useTranslation();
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
      <p className="eyebrow">{t("home.eyebrow")}</p><h1>{t("home.title")}</h1>
      <p>{t("home.description")}</p>
    </header>
    <section className="home-context" aria-labelledby="home-context-heading">
      <div><h2 id="home-context-heading">{t("home.contextTitle")}</h2><p>{t("home.contextDescription")}</p></div>
      <label htmlFor="home-context">{t("home.contextLabel")}</label><select id="home-context" value={context} onChange={(event) => setContext(event.target.value)}><option value="unassigned">{t("home.unassigned")}</option>{projects.map((project) => <option key={project.id} value={project.id} dir="auto">{project.name}</option>)}</select>
    </section>
    <section className="home-actions" aria-label={t("home.startHere")}>
      <CaptureLauncher />
      <Link className="action-card" to="/sources"><Icon name="knowledge" /><span><strong>{t("home.addDocument")}</strong><small>{t("home.addDocumentDescription")}</small></span></Link>
      <Link className="action-card" to="/projects"><Icon name="projects" /><span><strong>{t("home.createProject")}</strong><small>{t("home.createProjectDescription")}</small></span></Link>
      <Link className="action-card" to="/context-hub"><Icon name="knowledge" /><span><strong>{t("home.reviewKnowledge")}</strong><small>{t("home.reviewKnowledgeDescription")}</small></span></Link>
    </section>
    <section className="search-launcher" aria-labelledby="search-launcher-title">
      <Icon name="search" />
      <div><h2 id="search-launcher-title">{t("shell.searchAndAsk")}</h2><p>{t("home.searchDescription")}</p></div>
      <div className="actions"><Link className="button-link" to="/search">{t("home.searchKnowledge")}</Link><Link className="button-link secondary" to="/answers">{t("home.askQuestion")}</Link></div>
    </section>
    <div className="home-preview-grid">
      <section className="panel home-panel" aria-labelledby="pending-captures-heading"><div className="section-heading"><div><p className="eyebrow">{t("home.exactContext")}</p><h2 id="pending-captures-heading">{t("home.pendingCaptures")}</h2></div><Link to="/inbox">{t("home.openInbox")}</Link></div>
        {captureState === "loading" && <p>{t("home.loadingCaptures")}</p>}{captureState === "error" && <p className="empty-state">{t("home.capturesUnavailable")}</p>}{captureState === "ready" && captures.length === 0 && <p className="empty-state">{t("home.noPendingCaptures")}</p>}{captureState === "ready" && captures.length > 0 && <ul className="home-preview-list">{captures.map((item) => <li key={item.id}><BidiText>{item.content}</BidiText></li>)}</ul>}
      </section>
      <section className="panel home-panel" aria-labelledby="pending-proposals-heading"><div className="section-heading"><div><p className="eyebrow">{t("home.knowledgeReview")}</p><h2 id="pending-proposals-heading">{t("home.pendingProposals")}</h2></div><Link to="/proposals">{t("home.review")}</Link></div>
        {context === "unassigned" && <p className="empty-state">{t("home.chooseProject")}</p>}{context !== "unassigned" && proposalState === "loading" && <p>{t("home.loadingProposals")}</p>}{context !== "unassigned" && proposalState === "error" && <p className="empty-state">{t("home.proposalsUnavailable")}</p>}{context !== "unassigned" && proposalState === "ready" && proposals.length === 0 && <p className="empty-state">{t("home.noPendingProposals")}</p>}{context !== "unassigned" && proposalState === "ready" && proposals.length > 0 && <ul className="home-preview-list">{proposals.map((proposal) => <li key={proposal.id}><Link to={`/proposals/${proposal.id}`}><BidiText>{proposal.title?.trim() || proposal.content}</BidiText></Link></li>)}</ul>}
      </section>
      <section className="panel home-panel" aria-labelledby="notifications-heading"><div className="section-heading"><div><p className="eyebrow">{t("home.localNotices")}</p><h2 id="notifications-heading">{t("shell.notifications")}</h2></div><Link to="/notifications">{t("home.openInbox")}</Link></div>
        {notificationState === "loading" && <p>{t("home.loadingNotifications")}</p>}{notificationState === "error" && <p className="empty-state">{t("home.notificationsUnavailable")}</p>}{notificationState === "ready" && notifications.length === 0 && <p className="empty-state">{t("home.noUnreadNotifications")}</p>}{notificationState === "ready" && notifications.length > 0 && <ul className="home-preview-list">{notifications.map((item) => <li key={item.id}><strong><BidiText>{item.title}</BidiText></strong><small><TechnicalText>{item.severity}</TechnicalText></small></li>)}</ul>}
      </section>
    </div>
    <section className="panel home-panel" aria-labelledby="recent-projects">
      <div className="section-heading"><div><p className="eyebrow">{t("home.continueWorking")}</p><h2 id="recent-projects">{t("shell.projects")}</h2></div><Link to="/projects">{t("home.viewAll")}</Link></div>
      {projectState === "loading" && <div className="skeleton-grid" aria-label={t("home.loadingProjects")}><span /><span /><span /><span /></div>}
      {projectState === "error" && <p className="empty-state">{t("home.projectsUnavailable")}</p>}
      {projectState === "ready" && projects.length === 0 && <div className="empty-state"><p>{t("home.noProjects")}</p><Link to="/projects">{t("home.createFirstProject")}</Link></div>}
      {projectState === "ready" && projects.length > 0 && <ul className="project-card-grid">{projects.slice(0, 4).map((project) => <li key={project.id}><Link to={`/projects/${project.id}`} title={project.name}><strong><BidiText>{project.name}</BidiText></strong>{project.description?.trim() && <small title={project.description}><BidiText>{project.description}</BidiText></small>}</Link></li>)}</ul>}
    </section>
    <section className={`service-strip connection--${connection}`} aria-live="polite">
      <span className="connection__dot" aria-hidden="true" /><strong>{t("home.localServices")}</strong>
      <span>{t(connection === "loading" ? "home.checkingServices" : connection === "ready" ? "home.servicesReady" : "home.servicesUnavailable")}</span>
      {connection === "ready" && <><span className="sr-only">{t("home.healthy")}</span><span className="sr-only">{t("home.ready")}</span></>}
      {connection === "error" && <button className="text-button" type="button" onClick={retry}>{t("home.retry")}</button>}
      <Link to="/settings">{t("home.details")}</Link>
    </section>
  </div>;
}

function CommandPalette({ close }: { close: () => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const visible = commands.filter((command) => t(command.labelKey).toLowerCase().includes(query.trim().toLowerCase()));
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
      <h2 id="command-title" className="sr-only">{t("commandPalette.title")}</h2>
      <div className="command-search"><Icon name="search" /><input ref={input} aria-label={t("commandPalette.searchLabel")} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("commandPalette.searchPlaceholder")} /></div>
      <p className="command-hint">{t("commandPalette.navigateTo")}</p>
      <ul>{visible.map((command) => <li key={command.path}><button type="button" onClick={() => { navigate(command.path); close(); }}><Icon name={command.icon} /><span>{t(command.labelKey)}</span><small>{t("commandPalette.openWorkspace")}</small></button></li>)}</ul>
      {!visible.length && <p className="empty-state">{t("commandPalette.noMatches")}</p>}
      <footer><span><kbd dir="ltr">Esc</kbd> {t("commandPalette.close")}</span><span>{t("commandPalette.navigationOnly")}</span></footer>
    </section>
  </div>;
}

function NotFound() {
  const { t } = useTranslation();
  return <header className="page-header"><p className="eyebrow"><bdi dir="ltr">404</bdi></p><h1>{t("notFound.title")}</h1><p>{t("notFound.description")}</p><Link className="button-link" to="/">{t("notFound.returnHome")}</Link></header>;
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
  const { t } = useTranslation();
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
        <Link className="brand" to="/" aria-label={t("shell.brandHome")}><span className="brand__mark">S</span><span className="brand__text">Second Brain</span></Link>
        <button className="icon-button collapse-button tooltip" type="button" aria-label={t(collapsed ? "shell.expandNavigation" : "shell.collapseNavigation")} data-tooltip={t(collapsed ? "shell.expandNavigation" : "shell.collapseNavigation")} onClick={() => setCollapsed((value) => !value)}><Icon name="menu" /></button>
      </div>
      <nav id={navigationId} aria-label={t("shell.primaryNavigation")}><ul>{groups.map((group) => {
        const active = isPathInGroup(location.pathname, group);
        const expanded = active || expandedGroups.has(group.path);
        const child = group.items.find((item) => isPathMatch(location.pathname, item.path));
        const groupLabel = t(group.labelKey);
        const compactLabel = child ? t("shell.compactGroup", { group: groupLabel, item: t(child.labelKey) }) : groupLabel;
        return <li className={`nav-group${active ? " nav-group--active" : ""}`} key={group.path}>
          <div className="nav-group__row">
            <NavLink
              end={group.path === "/"}
              to={group.path}
              aria-label={collapsed ? compactLabel : undefined}
              className={({ isActive }) => `${collapsed ? "tooltip " : ""}${active || isActive ? "active" : ""}`.trim()}
              data-tooltip={collapsed ? compactLabel : undefined}
            ><Icon name={group.icon} /><span>{groupLabel}</span></NavLink>
            {!!group.items.length && !collapsed && <button className="nav-group__toggle" type="button" aria-label={t(expanded ? "shell.collapseGroup" : "shell.expandGroup", { group: groupLabel })} aria-expanded={expanded} onClick={() => toggleGroup(group.path)}><Icon name="chevron" /></button>}
          </div>
          {!!group.items.length && expanded && <ul className="nav-sublist">{group.items.map((item) => <li key={item.path}><NavLink to={item.path}>{t(item.labelKey)}</NavLink></li>)}</ul>}
        </li>;
      })}</ul></nav>
      <div className="sidebar__footer">
        <CaptureLauncher />
        <button ref={paletteTrigger} className={`command-trigger${collapsed ? " tooltip" : ""}`} type="button" aria-label={collapsed ? t("shell.quickSwitch") : undefined} data-tooltip={collapsed ? t("shell.quickSwitchShortcut") : undefined} aria-keyshortcuts="Control+K" onClick={() => setPalette(true)}><Icon name="command" /><span>{t("shell.quickSwitch")}</span><kbd dir="ltr">Ctrl K</kbd></button>
        <button className={`theme-toggle${collapsed ? " tooltip" : ""}`} type="button" aria-label={t(dark ? "shell.useLightTheme" : "shell.useDarkTheme")} data-tooltip={collapsed ? t(dark ? "shell.useLightTheme" : "shell.useDarkTheme") : undefined} onClick={() => setDark((value) => !value)}><Icon name={dark ? "sun" : "moon"} /><span>{t(dark ? "shell.useLightTheme" : "shell.useDarkTheme")}</span></button>
        <p className="sidebar__note"><span className="connection__dot" /> {t("shell.localFirstWorkspace")}</p>
      </div>
    </aside>
    <button className="mobile-menu" type="button" aria-label={t("shell.openNavigation")} aria-controls={navigationId} aria-expanded={mobileOpen} onClick={() => setMobileOpen((value) => !value)}><Icon name="menu" /></button>
    {mobileOpen && <button className="sidebar-scrim" type="button" aria-label={t("shell.closeNavigation")} onClick={() => setMobileOpen(false)} />}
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
