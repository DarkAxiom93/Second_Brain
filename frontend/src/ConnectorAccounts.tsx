import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { ApiConflictError, connectorLifecycle, createConnectorAccount, getConnectorSyncStatus, listConnectorAccounts, listProjects, refreshConnectorAccount, type ConnectorAccount, type ConnectorSyncRun, type ProjectRead } from "./api/client";
import { BidiText, TechnicalText } from "./i18n/BidiText";

const REFERENCE = /^sbcred:v1:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const REPOSITORY = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export function ConnectorAccounts() {
  const { t } = useTranslation();
  const [accounts, setAccounts] = useState<ConnectorAccount[]>([]);
  const [projects, setProjects] = useState<ProjectRead[]>([]);
  const [identity, setIdentity] = useState("");
  const [credentialReference, setCredentialReference] = useState("");
  const [scope, setScope] = useState("unassigned");
  const [repositories, setRepositories] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState<string | null>(null);
  const [syncRuns, setSyncRuns] = useState<Record<string, ConnectorSyncRun | null>>({});
  const statusRef = useRef<HTMLParagraphElement>(null);

  const announce = (value: string) => { setMessage(value); requestAnimationFrame(() => statusRef.current?.focus()); };
  const loadAccounts = async () => {
    const loaded = await listConnectorAccounts(); setAccounts(loaded);
    const statuses = await Promise.all(loaded.map(async account => [account.id, await getConnectorSyncStatus(account.id)] as const));
    setSyncRuns(Object.fromEntries(statuses));
  };
  const refresh = async () => {
    setBusy(true);
    try { await loadAccounts(); announce(t("settings.connectorsRefreshed")); }
    catch { announce(t("settings.connectorsLoadFailed")); }
    finally { setBusy(false); }
  };
  const loadProjects = async () => {
    setBusy(true);
    try { setProjects(await listProjects(100, 0)); announce(t("settings.projectsLoaded")); }
    catch { announce(t("settings.projectsLoadFailed")); }
    finally { setBusy(false); }
  };
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    const repoList = repositories.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    if (!identity.trim() || !REFERENCE.test(credentialReference) || repoList.length < 1 || repoList.length > 32 || repoList.some(x => !REPOSITORY.test(x)) || (scope !== "unassigned" && !projects.some(x => x.id === scope))) {
      announce(t("settings.connectorValidation")); return;
    }
    setBusy(true);
    try {
      await createConnectorAccount({ external_account_identity: identity.trim(), credential_reference: credentialReference, scope: scope === "unassigned" ? { kind: "unassigned", project_id: null } : { kind: "project", project_id: scope }, repositories: repoList });
      setCredentialReference(""); setIdentity(""); setRepositories(""); setScope("unassigned");
      await loadAccounts(); announce(t("settings.connectorCreated"));
    } catch { setCredentialReference(""); announce(t("settings.connectorCreateFailed")); }
    finally { setBusy(false); }
  };
  const mutate = async (account: ConnectorAccount, action: "disable" | "re-enable" | "revoke") => {
    if (action === "revoke" && !window.confirm(t("settings.connectorRevokeConfirm"))) return;
    setBusy(true);
    try {
      const updated = await connectorLifecycle(account.id, action, account.revision);
      setAccounts(values => values.map(value => value.id === updated.id ? updated : value)); announce(t("settings.connectorActionComplete", { action }));
    } catch (error) {
      if (error instanceof ApiConflictError) { try { await loadAccounts(); announce(t("settings.connectorConflict")); } catch { announce(t("settings.connectorConflictRefreshFailed")); } }
      else announce(t("settings.connectorActionFailed"));
    } finally { setBusy(false); }
  };
  const sync = async (account: ConnectorAccount) => {
    setSyncBusy(account.id);
    try {
      const result = await refreshConnectorAccount(account.id, account.revision);
      setSyncRuns(values => ({ ...values, [account.id]: result }));
      setAccounts(await listConnectorAccounts());
      announce(t("settings.githubRefreshResult", { status: result.status }));
    } catch (error) {
      if (error instanceof ApiConflictError) { try { await loadAccounts(); announce(t("settings.githubRefreshConflict")); } catch { announce(t("settings.githubRefreshConflictFailed")); } }
      else announce(t("settings.githubRefreshFailed"));
    } finally { setSyncBusy(null); }
  };

  return <section className="panel operations-panel" aria-labelledby="connector-heading">
    <h2 id="connector-heading">{t("settings.githubAccounts")}</h2>
    <p>{t("settings.githubCredentialPrefix")} <TechnicalText>scripts/manage-credential.ps1</TechnicalText>{t("settings.githubCredentialMiddle")} <TechnicalText>sbcred:v1:&lt;UUIDv4&gt;</TechnicalText> {t("settings.githubCredentialSuffix")}</p>
    <div className="actions"><button type="button" onClick={() => void refresh()} disabled={busy}>{t("settings.loadAccounts")}</button><button type="button" onClick={() => void loadProjects()} disabled={busy}>{t("settings.loadScopeProjects")}</button></div>
    <p ref={statusRef} tabIndex={-1} role="status" aria-live="polite">{message}</p>
    <form onSubmit={event => void create(event)} autoComplete="off">
      <label htmlFor="connector-identity">{t("settings.externalIdentity")} <span>{t("settings.operatorUnvalidated")}</span></label>
      <input dir="auto" id="connector-identity" value={identity} maxLength={255} onChange={event => setIdentity(event.target.value)} autoComplete="off" />
      <label htmlFor="connector-reference">{t("settings.credentialReference")}</label>
      <input dir="ltr" id="connector-reference" value={credentialReference} onChange={event => setCredentialReference(event.target.value)} placeholder="sbcred:v1:00000000-0000-4000-8000-000000000000" autoComplete="off" spellCheck={false} />
      <label htmlFor="connector-scope">{t("settings.projectScope")}</label>
      <select id="connector-scope" value={scope} onChange={event => setScope(event.target.value)}><option value="unassigned">{t("settings.unassignedRestricted")}</option>{projects.map(project => <option dir="auto" key={project.id} value={project.id}>{project.name}</option>)}</select>
      <label htmlFor="connector-repositories">{t("settings.repositoryAllowlist")} <span>{t("settings.repositoryHint")}</span></label>
      <textarea dir="ltr" id="connector-repositories" value={repositories} onChange={event => setRepositories(event.target.value)} />
      <button type="submit" disabled={busy}>{t("settings.createGithubAccount")}</button>
    </form>
    {accounts.length === 0 ? <p>{t("settings.noConnectorAccounts")}</p> : <ul className="connector-list">{accounts.map(account => { const run = syncRuns[account.id]; const scopeName=account.scope.kind === "unassigned" ? t("settings.unassigned") : projects.find(project => project.id === account.scope.project_id)?.name ?? account.scope.project_id; return <li key={account.id}><h3><BidiText>{account.external_account_identity}</BidiText></h3><p><TechnicalText>{account.lifecycle}</TechnicalText> · <TechnicalText>{account.validation_status}</TechnicalText> · {t("settings.revision")} <TechnicalText>{String(account.revision)}</TechnicalText></p><p>{t("settings.scope")} <BidiText>{scopeName}</BidiText></p><p>{t("settings.repositories")} <TechnicalText>{account.repositories.join(", ")}</TechnicalText></p>{run && <p>{t("settings.latestRefresh")} <TechnicalText>{run.status}</TechnicalText> · {t("settings.seen")} {run.items_seen}, {t("settings.created")} {run.items_created}, {t("settings.unchanged")} {run.items_unchanged}{run.safe_error_code && <> · <TechnicalText>{run.safe_error_code}</TechnicalText></>}</p>}<div className="actions">{account.lifecycle === "enabled" && <button type="button" disabled={busy || syncBusy === account.id} onClick={() => void sync(account)}>{syncBusy === account.id ? t("settings.refreshing") : t("settings.refreshGithub")}</button>}{account.lifecycle === "enabled" && <button type="button" disabled={busy || syncBusy === account.id} onClick={() => void mutate(account, "disable")}>{t("settings.disable")}</button>}{account.lifecycle === "disabled" && <button type="button" disabled={busy} onClick={() => void mutate(account, "re-enable")}>{t("settings.reEnable")}</button>}{account.lifecycle !== "revoked" && <button type="button" className="danger" disabled={busy || syncBusy === account.id} onClick={() => void mutate(account, "revoke")}>{t("settings.revoke")}</button>}</div></li>; })}</ul>}
  </section>;
}
