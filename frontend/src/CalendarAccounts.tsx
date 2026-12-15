import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { ApiConflictError, calendarLifecycle, createCalendarAccount, listCalendarAccounts, listCalendarSyncRuns, listProjects, refreshCalendarAccount, revokeCalendarAccount, updateCalendarAccount, type CalendarAccount, type CalendarSyncRun, type ProjectRead } from "./api/client";
import { BidiText, TechnicalText } from "./i18n/BidiText";

const REFERENCE = /^sbcred:v1:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const FINGERPRINT = /^[0-9a-f]{64}$/;

export function CalendarAccounts() {
  const { t } = useTranslation();
  const [accounts, setAccounts] = useState<CalendarAccount[]>([]); const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [reference, setReference] = useState(""); const [fingerprint, setFingerprint] = useState(""); const [scope, setScope] = useState("unassigned"); const [calendars, setCalendars] = useState("");
  const [editing, setEditing] = useState<CalendarAccount | null>(null); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const statusRef = useRef<HTMLParagraphElement>(null);
  const [syncRuns, setSyncRuns] = useState<Record<string, CalendarSyncRun[]>>({});
  const announce = (value: string) => setMessage(value);
  useEffect(() => { if (message) statusRef.current?.focus(); }, [message]);
  const load = async () => { setAccounts(await listCalendarAccounts()); };
  const loadAccounts = async () => { setBusy(true); try { await load(); announce(t("settings.calendarRefreshed")); } catch { announce(t("settings.calendarLoadFailed")); } finally { setBusy(false); } };
  const loadScopeProjects = async () => { setBusy(true); try { setProjects(await listProjects(100, 0)); announce(t("settings.calendarProjectsLoaded")); } catch { announce(t("settings.projectsLoadFailed")); } finally { setBusy(false); } };
  const values = () => calendars.split(/\r?\n/).filter(value => value.length > 0);
  const valid = (ids: string[]) => ids.length >= 1 && ids.length <= 10 && new Set(ids).size === ids.length && ids.every(value => value === value.trim() && value.length <= 1024) && (scope === "unassigned" || projects.some(project => project.id === scope));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); const ids = values();
    if (!valid(ids) || (!editing && (!REFERENCE.test(reference) || !FINGERPRINT.test(fingerprint)))) { announce(t("settings.calendarValidation")); return; }
    setBusy(true); try {
      const exactScope = scope === "unassigned" ? { kind: "unassigned" as const, project_id: null } : { kind: "project" as const, project_id: scope };
      if (editing) await updateCalendarAccount(editing.id, { expected_revision: editing.configuration_revision, scope: exactScope, calendar_ids: ids });
      else await createCalendarAccount({ credential_reference: reference, account_fingerprint: fingerprint, scope: exactScope, calendar_ids: ids });
      setReference(""); setFingerprint(""); setCalendars(""); setScope("unassigned"); setEditing(null); await load(); announce(editing ? t("settings.calendarSaved") : t("settings.calendarConfigured"));
    } catch (error) { setReference(""); if (error instanceof ApiConflictError) { try { await load(); announce(t("settings.calendarConflict")); } catch { announce(t("settings.calendarConflictFailed")); } } else announce(t("settings.calendarConfigureFailed")); } finally { setBusy(false); }
  };
  const beginEdit = (account: CalendarAccount) => { setEditing(account); setScope(account.scope.project_id ?? "unassigned"); setCalendars(account.calendar_ids.join("\n")); announce(t("settings.calendarEditing")); };
  const mutate = async (account: CalendarAccount, action: "disable" | "re-enable" | "revoke") => {
    if (action === "revoke" && !window.confirm(t("settings.calendarRevokeConfirm"))) return;
    setBusy(true); try { let note = ""; if (action === "revoke") { const result = await revokeCalendarAccount(account.id, account.configuration_revision); note = t("settings.calendarRevokeResult",{provider:result.provider_revoked?t("settings.completed"):t("settings.notCompleted"),local:result.local_deleted?t("settings.completed"):t("settings.notCompleted")}); } else await calendarLifecycle(account.id, action, account.configuration_revision); await load(); announce(t("settings.calendarActionComplete",{action,note})); }
    catch (error) { if (error instanceof ApiConflictError) { try { await load(); announce(t("settings.calendarConflict")); } catch { announce(t("settings.calendarLifecycleConflictFailed")); } } else announce(t("settings.calendarActionFailed")); } finally { setBusy(false); }
  };
  const loadRuns = async (account: CalendarAccount) => { setBusy(true); try { const runs = await listCalendarSyncRuns(account.id); setSyncRuns(value => ({ ...value, [account.id]: runs })); announce(t("settings.calendarHistoryRefreshed")); } catch { announce(t("settings.calendarHistoryFailed")); } finally { setBusy(false); } };
  const refresh = async (account: CalendarAccount) => { setBusy(true); try { const runs = await refreshCalendarAccount(account.id, account.configuration_revision); setSyncRuns(value => ({ ...value, [account.id]: runs })); announce(t("settings.calendarManualComplete")); } catch (error) { if (error instanceof ApiConflictError) { try { await load(); announce(t("settings.calendarRefreshConflict")); } catch { announce(t("settings.calendarRefreshStale")); } } else announce(t("settings.calendarRefreshFailed")); } finally { setBusy(false); } };
  return <section className="panel operations-panel" aria-labelledby="calendar-account-heading"><h2 id="calendar-account-heading">{t("settings.calendarAccounts")}</h2>
    <p>{t("settings.calendarSecurity")}</p>
    <div className="actions"><button type="button" disabled={busy} onClick={() => void loadAccounts()}>{t("settings.loadCalendarAccounts")}</button><button type="button" disabled={busy} onClick={() => void loadScopeProjects()}>{t("settings.loadScopeProjects")}</button></div>
    <p ref={statusRef} tabIndex={-1} role="status" aria-live="polite">{message}</p>
    <form onSubmit={event => void submit(event)} autoComplete="off"><h3>{editing ? t("settings.editCalendar") : t("settings.configureCalendar")}</h3>
      {!editing && <><label htmlFor="calendar-reference">{t("settings.credentialReference")}</label><input dir="ltr" id="calendar-reference" value={reference} onChange={event => setReference(event.target.value)} autoComplete="off" spellCheck={false} />
      <label htmlFor="calendar-fingerprint">{t("settings.accountFingerprint")}</label><input dir="ltr" id="calendar-fingerprint" value={fingerprint} onChange={event => setFingerprint(event.target.value)} maxLength={64} autoComplete="off" spellCheck={false} /></>}
      <label htmlFor="calendar-scope">{t("settings.projectScope")}</label><select id="calendar-scope" value={scope} onChange={event => setScope(event.target.value)}><option value="unassigned">{t("settings.unassignedNeverAll")}</option>{projects.map(project => <option dir="auto" key={project.id} value={project.id}>{project.name}</option>)}</select>
      <label htmlFor="calendar-ids">{t("settings.calendarAllowlist")} <span>{t("settings.calendarHint")}</span></label><textarea dir="ltr" id="calendar-ids" value={calendars} onChange={event => setCalendars(event.target.value)} />
      <div className="actions"><button type="submit" disabled={busy}>{editing ? t("settings.saveCalendarRevision") : t("settings.configureEnabledCalendar")}</button>{editing && <button type="button" onClick={() => { setEditing(null); setCalendars(""); setScope("unassigned"); }}>{t("settings.cancelEdit")}</button>}</div>
    </form>
    {accounts.length === 0 ? <p>{t("settings.noCalendarAccounts")}</p> : <ul className="connector-list">{accounts.map(account => {const scopeName=account.scope.kind === "unassigned" ? t("settings.unassigned") : projects.find(project => project.id === account.scope.project_id)?.name ?? account.scope.project_id;return <li key={account.id}><h3>{t("settings.calendarAccount")} <TechnicalText>{account.id}</TechnicalText></h3><p><TechnicalText>{account.lifecycle}</TechnicalText> · {t("settings.credential")} <TechnicalText>{account.credential_status}</TechnicalText> · {t("settings.revision")} <TechnicalText>{String(account.configuration_revision)}</TechnicalText></p><p>{t("settings.accountFingerprint")} <TechnicalText>{account.account_fingerprint}</TechnicalText></p><p>{t("settings.scope")} <BidiText>{scopeName}</BidiText></p><p>{t("settings.calendarIds")}</p><ul>{account.calendar_ids.map(id => <li key={id}><TechnicalText>{id}</TechnicalText></li>)}</ul><div className="actions">{account.lifecycle === "enabled" && <><button type="button" disabled={busy || account.credential_status !== "valid"} onClick={() => void refresh(account)}>{t("settings.refreshCalendars")}</button><button type="button" disabled={busy} onClick={() => void mutate(account, "disable")}>{t("settings.disable")}</button></>}{account.lifecycle === "disabled" && <><button type="button" disabled={busy} onClick={() => beginEdit(account)}>{t("settings.editConfiguration")}</button><button type="button" disabled={busy || account.credential_status !== "valid"} onClick={() => void mutate(account, "re-enable")}>{t("settings.reEnable")}</button></>}{account.lifecycle !== "revoked" && <button type="button" className="danger" disabled={busy} onClick={() => void mutate(account, "revoke")}>{t("settings.revokeCredential")}</button>}<button type="button" disabled={busy} onClick={() => void loadRuns(account)}>{t("settings.loadSyncHistory")}</button></div>{(syncRuns[account.id] ?? []).length > 0 && <div aria-label={t("settings.syncHistoryLabel",{id:account.id})}><h4>{t("settings.syncHistory")}</h4><ul>{syncRuns[account.id].map(run => <li key={run.id}><TechnicalText>{run.calendar_id}</TechnicalText>: <TechnicalText>{run.status}</TechnicalText>; {t("settings.seen")} {run.items_seen}, {t("settings.written")} {run.items_written}, {t("settings.unchanged")} {run.items_unchanged}{run.safe_failure_code && <>; {t("settings.failure")} <TechnicalText>{run.safe_failure_code}</TechnicalText></>}</li>)}</ul></div>}</li>})}</ul>}
  </section>;
}
