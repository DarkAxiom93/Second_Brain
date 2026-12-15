import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  getHealth,
  getOperationsDiagnostics,
  getOperationsMaintenanceAudit,
  getReadiness,
  executeProjectImport,
  exportProject,
  listProjects,
  validateProjectImport,
  type ProjectImportPlan,
  type ProjectRead,
  type OperationsDiagnostics,
  type OperationsMaintenanceAudit,
} from "./api/client";
import { ConnectorAccounts } from "./ConnectorAccounts";
import { CalendarAccounts } from "./CalendarAccounts";
import { LanguagePreference } from "./i18n/LanguagePreference";
import { PageHeader } from "./Workspace";
import { activeLanguage } from "./i18n";
import { BidiText, TechnicalText } from "./i18n/BidiText";
import { formatDateTime, formatNumber } from "./i18n/format";

type LoadState = "loading" | "ready" | "error";

export function Settings({ dark = document.documentElement.dataset.theme === "dark", onToggleTheme }: { dark?: boolean; onToggleTheme?: () => void }) {
  const { t } = useTranslation();
  const language = activeLanguage();
  const findingLabel=(value:string)=>value==="active_expiration_due"?t("settings.activeExpirationDue"):value==="active_future_expiration"?t("settings.activeFutureExpiration"):value==="active_missing_embedding"?t("settings.activeMissingEmbedding"):value==="active_stale_embedding"?t("settings.activeStaleEmbedding"):value==="expired_missing_expires_at"?t("settings.expiredMissingTimestamp"):value==="non_active_with_embedding"?t("settings.nonActiveEmbedding"):value;
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(false);
  const [health, setHealth] = useState<LoadState>("loading");
  const [diagnosticsState, setDiagnosticsState] = useState<LoadState>("loading");
  const [maintenanceState, setMaintenanceState] = useState<LoadState>("loading");
  const [diagnostics, setDiagnostics] = useState<OperationsDiagnostics | null>(null);
  const [maintenance, setMaintenance] = useState<OperationsMaintenanceAudit | null>(null);
  const activeRef = useRef(false);
  const summaryRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLHeadingElement>(null);
  const initial = useRef(true);
  const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [projectOffset, setProjectOffset] = useState(0);
  const [selectedProject, setSelectedProject] = useState("");
  const [exportState, setExportState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [plan, setPlan] = useState<ProjectImportPlan | null>(null);
  const [importState, setImportState] = useState<"idle" | "validating" | "executing" | "success" | "error">("idle");
  const [confirmationId, setConfirmationId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const operationController = useRef<AbortController | null>(null);
  const selectedFileRef = useRef<File | null>(null);
  const planRef = useRef<HTMLHeadingElement>(null);
  const importErrorRef = useRef<HTMLParagraphElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const projectPageSize = 20;
  const maxBundleSize = 128 * 1024 * 1024;

  const loadProjects = async (offset: number) => {
    try { const page = await listProjects(projectPageSize, offset); setProjects(page); setProjectOffset(offset); if (!page.some(p => p.id === selectedProject)) setSelectedProject(""); }
    catch { setProjects([]); setExportState("error"); }
  };
  const startExport = async () => {
    if (!selectedProject || exportState === "loading") return;
    const controller = new AbortController(); operationController.current = controller; setExportState("loading");
    try {
      const download = await exportProject(selectedProject, controller.signal);
      const url = URL.createObjectURL(download.blob); try { const anchor = document.createElement("a"); anchor.href = url; anchor.download = download.filename; anchor.click(); } finally { URL.revokeObjectURL(url); } setExportState("success");
    } catch { if (!controller.signal.aborted) setExportState("error"); }
    finally { operationController.current = null; }
  };
  const chooseFile = (selected: File | null) => {
    operationController.current?.abort(); selectedFileRef.current = selected; setFile(selected); setPlan(null); setConfirmationId(""); setConfirmed(false); setImportState("idle");
    setFileError(!selected ? t("settings.selectBundle") : !selected.name.toLowerCase().endsWith(".sbexport") ? t("settings.bundleExtension") : selected.size === 0 ? t("settings.bundleEmpty") : selected.size > maxBundleSize ? t("settings.bundleTooLarge") : "");
  };
  const validateBundle = async () => {
    if (!file || fileError || importState === "validating") return;
    const activeFile = file; const controller = new AbortController(); operationController.current = controller; setPlan(null); setImportState("validating");
    try { const value = await validateProjectImport(activeFile, controller.signal); if (selectedFileRef.current === activeFile) { setPlan(value); setImportState("idle"); requestAnimationFrame(() => planRef.current?.focus()); } }
    catch { if (!controller.signal.aborted) { setImportState("error"); requestAnimationFrame(() => importErrorRef.current?.focus()); } }
    finally { operationController.current = null; }
  };
  const executeBundle = async () => {
    if (!file || !plan?.importable || confirmationId !== plan.project_id || !confirmed || importState === "executing") return;
    const activeFile = file; const controller = new AbortController(); operationController.current = controller; setImportState("executing");
    try { await executeProjectImport(activeFile, plan.project_id, plan.bundle_sha256, controller.signal); setPlan(null); setConfirmed(false); setConfirmationId(""); setImportState("success"); requestAnimationFrame(() => successRef.current?.focus()); }
    catch { if (!controller.signal.aborted) { setPlan(null); setImportState("error"); requestAnimationFrame(() => importErrorRef.current?.focus()); } }
    finally { operationController.current = null; }
  };

  const refresh = useCallback(() => {
    if (activeRef.current) return;
    activeRef.current = true;
    setActive(true);
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    activeRef.current = true;
    setActive(true);
    setHealth("loading");
    setDiagnosticsState("loading");
    setMaintenanceState("loading");
    Promise.allSettled([
      Promise.all([getHealth(controller.signal), getReadiness(controller.signal)]),
      getOperationsDiagnostics(controller.signal),
      getOperationsMaintenanceAudit(controller.signal),
    ]).then(([services, diagnosticResult, maintenanceResult]) => {
      if (controller.signal.aborted) return;
      setHealth(services.status === "fulfilled" ? "ready" : "error");
      if (diagnosticResult.status === "fulfilled") {
        setDiagnostics(diagnosticResult.value); setDiagnosticsState("ready");
      } else { setDiagnostics(null); setDiagnosticsState("error"); }
      if (maintenanceResult.status === "fulfilled") {
        setMaintenance(maintenanceResult.value); setMaintenanceState("ready");
      } else { setMaintenance(null); setMaintenanceState("error"); }
      setActive(false);
      activeRef.current = false;
      if (!initial.current) {
        window.requestAnimationFrame(() => {
          if (services.status === "rejected" && diagnosticResult.status === "rejected" && maintenanceResult.status === "rejected") errorRef.current?.focus();
          else summaryRef.current?.focus();
        });
      }
      initial.current = false;
    });
    return () => controller.abort();
  }, [attempt]);

  const activeCount = maintenance?.counts_by_status.active ?? 0;
  const missing = maintenance?.findings.find((item) => item.finding_id === "active_missing_embedding")?.count ?? 0;
  const stale = maintenance?.findings.find((item) => item.finding_id === "active_stale_embedding")?.count ?? 0;
  const embeddedCurrent = Math.max(0, activeCount - missing - stale);
  const allFailed = health === "error" && diagnosticsState === "error" && maintenanceState === "error";

  return <>
    <PageHeader eyebrow={t("settings.eyebrow")} title={t("settings.title")} description={t("settings.description")} actions={<button type="button" onClick={refresh} disabled={active}>{active ? t("settings.refreshing") : t("settings.refresh")}</button>} />
    <nav className="settings-category-nav" aria-label={t("settings.categories")}><a href="#appearance-settings">{t("settings.appearance")}</a><a href="#ai-settings">{t("settings.aiProviders")}</a><a href="#connection-settings">{t("settings.connections")}</a><a href="#data-settings">{t("settings.dataManagement")}</a><a href="#health-settings">{t("settings.systemHealth")}</a><a href="#advanced-settings">{t("settings.advanced")}</a></nav>
    <details id="appearance-settings" className="settings-category"><summary><strong>{t("settings.appearance")}</strong><span>{t("settings.appearanceSummary")}</span></summary><section className="panel"><h2>{t("settings.colorTheme")}</h2><p>{t("settings.themeSession")}</p>{onToggleTheme ? <button type="button" onClick={onToggleTheme}>{t("settings.switchAppearance",{theme:dark?t("settings.light"):t("settings.dark")})}</button> : <p>{t("settings.useSidebarTheme")}</p>}</section><LanguagePreference /></details>
    <details id="ai-settings" className="settings-category"><summary><strong>{t("settings.aiConfiguration")}</strong><span>{t("settings.aiSummary")}</span></summary><section className="panel"><h2>{t("settings.providerConfiguration")}</h2><p>{t("settings.providerSecurity")}</p><p>{t("settings.providerPaths")}</p></section>
    <section className="panel" aria-labelledby="embedding-heading"><details className="settings-disclosure"><summary><span id="embedding-heading">{t("settings.embeddingCoverage")}</span><small>{t("settings.derivedCoverage")}</small></summary>
      {maintenanceState === "loading" && <p role="status">{t("settings.loadingEmbedding")}</p>}
      {maintenanceState === "error" && <p role="alert">{t("settings.embeddingFailed")}</p>}
      {maintenanceState === "ready" && <dl className="count-grid"><div><dt>{t("settings.activeMemories")}</dt><dd>{formatNumber(activeCount,language)}</dd></div><div><dt>{t("settings.currentEmbeddings")}</dt><dd>{formatNumber(embeddedCurrent,language)}</dd></div><div><dt>{t("settings.missingEmbeddings")}</dt><dd>{formatNumber(missing,language)}</dd></div><div><dt>{t("settings.staleEmbeddings")}</dt><dd>{formatNumber(stale,language)}</dd></div></dl>}
    </details></section></details>
    <details id="health-settings" className="settings-category" open><summary><strong>{t("settings.systemHealth")}</strong><span>{t("settings.healthSummary")}</span></summary>
    <section className="status-card settings-summary" aria-labelledby="operations-summary-heading" aria-live="polite">
      <h2 id="operations-summary-heading" ref={summaryRef} tabIndex={-1}>{t("settings.dashboardSummary")}</h2>
      {active && <p role="status">{t("settings.loadingOperational")}</p>}
      {!active && allFailed && <><h3 ref={errorRef} tabIndex={-1}>{t("settings.operationalUnavailable")}</h3><p role="alert">{t("settings.operationalFailed")}</p></>}
      {!active && !allFailed && <p>{diagnostics?.diagnostics_status === "unhealthy" || health === "error" ? t("settings.unhealthySummary") : diagnostics?.warning_count ? t("settings.warningSummary") : t("settings.healthySummary")}</p>}
    </section>
    <section className="panel" aria-labelledby="health-heading"><h2 id="health-heading">{t("settings.healthReadiness")}</h2>
      {health === "loading" && <p role="status">{t("settings.checkingHealth")}</p>}
      {health === "ready" && <dl className="service-grid"><div><dt>{t("settings.apiHealth")}</dt><dd>{t("settings.passedHealthy")}</dd></div><div><dt>{t("settings.databaseReadiness")}</dt><dd>{t("settings.passedReady")}</dd></div></dl>}
      {health === "error" && <p role="alert" className="critical-status">{t("settings.healthFailed")}</p>}
    </section></details>
    <details id="advanced-settings" className="settings-category"><summary><strong>{t("settings.advancedDiagnostics")}</strong><span>{t("settings.advancedSummary")}</span></summary>
    <section className="panel operations-panel" aria-labelledby="diagnostics-heading"><details className="settings-disclosure"><summary><span id="diagnostics-heading">{t("settings.systemDiagnostics")}</span><small>{t("settings.diagnosticSummary")}</small></summary>
      {diagnosticsState === "loading" && <p role="status">{t("settings.loadingDiagnostics")}</p>}
      {diagnosticsState === "error" && <p role="alert">{t("settings.diagnosticsFailed")}</p>}
      {diagnosticsState === "ready" && diagnostics && <><p><strong>{diagnostics.diagnostics_status === "healthy" ? t("settings.healthy") : t("settings.unhealthy")}</strong> — {t("settings.diagnosticCounts",{warnings:formatNumber(diagnostics.warning_count,language),failures:formatNumber(diagnostics.failure_count,language),captured:formatDateTime(diagnostics.captured_at,language)})}</p><ul className="operations-list">{diagnostics.checks.map((check) => <li key={`${check.category}-${check.check_id}`}><span className={`status-label status-label--${check.status}`}>{check.status === "passed" ? t("settings.passed") : check.status === "warning" ? t("settings.warning") : t("settings.failed")}</span><div><strong><TechnicalText>{check.check_id}</TechnicalText></strong><small><TechnicalText>{check.category}</TechnicalText></small><p><BidiText>{check.message}</BidiText></p></div></li>)}</ul><h3>{t("settings.informationalAggregates")}</h3><dl className="count-grid">{Object.entries(diagnostics.aggregate_counts).map(([name, count]) => <div key={name} data-aggregate-id={name}><dt><TechnicalText>{name}</TechnicalText></dt><dd>{formatNumber(count,language)}</dd></div>)}</dl></>}
    </details></section>
    <section className="panel operations-panel" aria-labelledby="maintenance-heading"><details className="settings-disclosure"><summary><span id="maintenance-heading">{t("settings.maintenanceAudit")}</span><small>{t("settings.advisoryOnly")}</small></summary>
      <p>{t("settings.maintenanceDescription")}</p>
      {maintenanceState === "loading" && <p role="status">{t("settings.loadingMaintenance")}</p>}
      {maintenanceState === "error" && <p role="alert">{t("settings.maintenanceFailed")}</p>}
      {maintenanceState === "ready" && maintenance && <><dl className="count-grid"><div><dt>{t("settings.totalMemories")}</dt><dd>{formatNumber(maintenance.total_memories,language)}</dd></div><div><dt>{t("settings.activeMemories")}</dt><dd>{formatNumber(activeCount,language)}</dd></div><div><dt>{t("settings.projectAssigned")}</dt><dd>{formatNumber(maintenance.project_assigned_memories,language)}</dd></div><div><dt>{t("settings.unassigned")}</dt><dd>{formatNumber(maintenance.unassigned_memories,language)}</dd></div></dl>{maintenance.findings.every((item) => item.count === 0) ? <p>{t("settings.noFindings")}</p> : <ul className="finding-list">{maintenance.findings.map((item) => <li key={item.finding_id}><span>{findingLabel(item.finding_id)}</span><strong>{formatNumber(item.count,language)}</strong></li>)}</ul>}</>}
    </details></section>
    </details>
    <details id="connection-settings" className="settings-category"><summary><strong>{t("settings.connections")}</strong><span>{t("settings.connectionsSummary")}</span></summary>
    <ConnectorAccounts />
    <CalendarAccounts />
    </details>
    <details id="data-settings" className="settings-category"><summary><strong>{t("settings.dataManagement")}</strong><span>{t("settings.dataSummary")}</span></summary>
    <section className="panel operations-panel" aria-labelledby="export-heading"><h2 id="export-heading">{t("settings.projectExport")}</h2><p>{t("settings.exportDescription")}</p>
      {projects.length === 0 ? <button type="button" onClick={() => void loadProjects(0)}>{t("settings.loadProjects")}</button> : <><label htmlFor="export-project">{t("settings.project")}</label><select id="export-project" value={selectedProject} onChange={e => setSelectedProject(e.target.value)}><option value="">{t("settings.selectProject")}</option>{projects.map(project => <option dir="auto" key={project.id} value={project.id}>{project.name}</option>)}</select><div className="actions"><button type="button" disabled={!selectedProject || exportState === "loading"} onClick={() => void startExport()}>{exportState === "loading" ? t("settings.exporting") : t("settings.exportSelected")}</button><button type="button" disabled={projectOffset === 0} onClick={() => void loadProjects(Math.max(0, projectOffset - projectPageSize))}>{t("settings.previousProjects")}</button><button type="button" disabled={projects.length < projectPageSize} onClick={() => void loadProjects(projectOffset + projectPageSize)}>{t("settings.nextProjects")}</button>{exportState === "loading" && <button type="button" onClick={() => operationController.current?.abort()}>{t("settings.cancelExport")}</button>}</div></>}
      <p aria-live="polite">{exportState === "success" ? t("settings.exportStarted") : exportState === "error" ? t("settings.exportFailed") : ""}</p>
    </section>
    <section className="panel operations-panel" aria-labelledby="validation-heading"><h2 id="validation-heading">{t("settings.importValidation")}</h2><p>{t("settings.validationDescription")}</p><label htmlFor="import-file">{t("settings.bundleLabel")}</label><input id="import-file" type="file" accept=".sbexport" onChange={e => chooseFile(e.currentTarget.files?.item(0) ?? null)} />{fileError && <p className="error-text" role="alert">{fileError}</p>}<div className="actions"><button type="button" disabled={!file || !!fileError || importState === "validating" || importState === "executing"} onClick={() => void validateBundle()}>{importState === "validating" ? t("settings.validating") : t("settings.validateBundle")}</button>{importState === "validating" && <button type="button" onClick={() => operationController.current?.abort()}>{t("settings.cancelValidation")}</button>}</div>
      {importState === "error" && <p ref={importErrorRef} tabIndex={-1} role="alert">{t("settings.importFailed")}</p>}
      {plan && <div className="import-plan" aria-live="polite"><h3 ref={planRef} tabIndex={-1}>{t("settings.importPlan")} {plan.importable ? t("settings.importable") : t("settings.conflicting")}</h3><dl className="count-grid"><div><dt>{t("settings.format")}</dt><dd><TechnicalText>{`${plan.format_name} v${plan.format_version}`}</TechnicalText></dd></div><div><dt>{t("settings.project")}</dt><dd><BidiText>{plan.project_name}</BidiText></dd></div><div><dt>{t("settings.projectId")}</dt><dd><TechnicalText>{plan.project_id}</TechnicalText></dd></div><div><dt>{t("settings.sourceRevision")}</dt><dd><TechnicalText>{plan.source_alembic_revision}</TechnicalText></dd></div><div><dt>{t("settings.bundleHash")}</dt><dd><TechnicalText>{plan.bundle_sha256}</TechnicalText></dd></div><div><dt>{t("settings.warningsConflicts")}</dt><dd>{formatNumber(plan.warning_count,language)} / {formatNumber(plan.conflict_count,language)}</dd></div></dl><h4>{t("settings.entityCounts")}</h4><dl className="count-grid">{Object.entries(plan.entity_counts).map(([name, count]) => <div key={name}><dt><TechnicalText>{name}</TechnicalText></dt><dd>{formatNumber(count,language)}</dd></div>)}</dl>{plan.conflicts.length > 0 && <><h4>{t("settings.conflicts")}</h4><ul>{plan.conflicts.map(message => <li key={message}><BidiText>{message}</BidiText></li>)}</ul></>}</div>}
    </section>
    <section className="panel operations-panel" aria-labelledby="execution-heading"><h2 id="execution-heading">{t("settings.controlledImport")}</h2><p><strong>{t("settings.irreversible")}</strong> {t("settings.importDescription")}</p><label htmlFor="confirm-project">{t("settings.typeProjectUuid")}</label><input dir="ltr" id="confirm-project" value={confirmationId} onChange={e => setConfirmationId(e.target.value)} disabled={!plan?.importable} /><label className="checkbox-row"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={!plan?.importable} /> {t("settings.confirmImport")}</label><button type="button" className="danger" disabled={!file || !plan?.importable || confirmationId !== plan?.project_id || !confirmed || importState === "executing"} onClick={() => void executeBundle()}>{importState === "executing" ? t("settings.importing") : t("settings.executeImport")}</button>{importState === "success" && <h3 ref={successRef} tabIndex={-1} aria-live="polite">{t("settings.importSuccess")}</h3>}</section>
    <section className="panel" aria-labelledby="limitations-heading"><h2 id="limitations-heading">{t("settings.limitations")}</h2><p>{t("settings.connectorLimitations")}</p><p>{t("settings.bundleLimitations")}</p></section></details>
  </>;
}
