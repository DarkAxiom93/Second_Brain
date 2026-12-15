import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";

import {
  AgentRunNotFoundError,
  ApiConflictError,
  cancelAgentRun,
  createAgentRun,
  executeAgentRun,
  getAgentExecution,
  getAgentPlan,
  getAgentRun,
  isProjectId,
  listAgentRuns,
  listApprovalRequests,
  planAgentRun,
  reviewApproval,
  type AgentExecution,
  type AgentPlan,
  type AgentRun,
  type ApprovalRequest,
} from "./api/client";
import { activeLanguage } from "./i18n";
import { BidiText, TechnicalText } from "./i18n/BidiText";
import { formatDateTime, formatNumber, formatList } from "./i18n/format";

const json = (value: unknown) => JSON.stringify(value, null, 2);
const cancellable = new Set([
  "created",
  "planning",
  "ready",
  "running",
  "awaiting_approval",
]);
const validKind = (value: string) =>
  value.length <= 100 && /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/.test(value);
const validVersion = (value: string) =>
  value.length <= 50 &&
  /^[A-Za-z0-9](?:[A-Za-z0-9._+-]*[A-Za-z0-9])?$/.test(value);
export function AgentRuns() {
  const { t } = useTranslation();
  const language = activeLanguage();
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [goal, setGoal] = useState("");
  const [agentChoice, setAgentChoice] = useState<
    "manual" | "research" | "memory_curator"
  >("manual");
  const [kind, setKind] = useState("manual");
  const [version, setVersion] = useState("1");
  const [scope, setScope] = useState<"unassigned" | "project">("unassigned");
  const [project, setProject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const goalRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const fixedIdentity = agentChoice !== "manual";

  useEffect(() => {
    const controller = new AbortController();
    setState("loading");
    listAgentRuns(controller.signal)
      .then((value) => {
        setRuns(value);
        setState("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setState("error");
      });
    return () => controller.abort();
  }, [attempt]);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cleanGoal = goal.trim();
    if (!cleanGoal) {
      setMessage("enterGoal");
      goalRef.current?.focus();
      return;
    }
    if (!validKind(kind)) {
      setMessage("invalidKind");
      document.getElementById("agent-kind")?.focus();
      return;
    }
    if (!validVersion(version)) {
      setMessage("invalidVersion");
      document.getElementById("agent-version")?.focus();
      return;
    }
    if (scope === "project" && !isProjectId(project)) {
      setMessage("invalidProject");
      document.getElementById("agent-project")?.focus();
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const run = await createAgentRun({
        project_id: scope === "project" ? project : null,
        agent_kind: kind,
        agent_version: version,
        goal_summary: cleanGoal,
      });
      navigate(`/agents/${run.id}`);
    } catch {
      setMessage("createFailed");
      setBusy(false);
    }
  }

  const describedBy = message ? "run-form-error" : undefined;
  const formMessage = () => {
    if (message === "enterGoal") return t("agents.enterGoal");
    if (message === "invalidKind") return t("agents.invalidKind");
    if (message === "invalidVersion") return t("agents.invalidVersion");
    if (message === "invalidProject") return t("agents.invalidProject");
    return t("agents.createFailed");
  };
  const stateLabel = (value: string): string => {
    if (value === "created") return t("agents.stateCreated");
    if (value === "planning") return t("agents.statePlanning");
    if (value === "ready") return t("agents.stateReady");
    if (value === "running") return t("agents.stateRunning");
    if (value === "awaiting_approval") return t("agents.stateAwaitingApproval");
    if (value === "completed") return t("agents.stateCompleted");
    if (value === "failed") return t("agents.stateFailed");
    if (value === "cancelled") return t("agents.stateCancelled");
    if (value === "expired") return t("agents.stateExpired");
    return t("agents.stateUnknown");
  };
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">{t("agents.eyebrow")}</p>
        <h1>{t("agents.title")}</h1>
        <p>{t("agents.description")}</p>
      </header>
      <section className="panel" aria-labelledby="create-run">
        <h2 id="create-run">{t("agents.createTitle")}</h2>
        <form noValidate onSubmit={submit}>
          <label htmlFor="agent-goal">{t("agents.goalSummary")}</label>
          <textarea
            dir="auto"
            ref={goalRef}
            id="agent-goal"
            maxLength={1000}
            aria-describedby={describedBy}
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            disabled={busy}
          />
          <label htmlFor="agent-choice">{t("agents.agentChoice")}</label>
          <select
            id="agent-choice"
            value={agentChoice}
            onChange={(event) => {
              const value = event.target.value as
                "manual" | "research" | "memory_curator";
              setAgentChoice(value);
              setKind(value === "manual" ? "manual" : value);
              setVersion("1");
            }}
            disabled={busy}
          >
            <option value="manual">{t("agents.manual")}</option>
            <option value="research">{t("agents.research")}</option>
            <option value="memory_curator">{t("agents.memoryCurator")}</option>
          </select>
          <label htmlFor="agent-kind">{t("agents.agentKind")}</label>
          <input
            dir="ltr"
            id="agent-kind"
            maxLength={100}
            aria-describedby={describedBy}
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            disabled={busy || fixedIdentity}
            readOnly={fixedIdentity}
          />
          <label htmlFor="agent-version">{t("agents.agentVersion")}</label>
          <input
            dir="ltr"
            id="agent-version"
            maxLength={50}
            aria-describedby={describedBy}
            value={version}
            onChange={(event) => setVersion(event.target.value)}
            disabled={busy || fixedIdentity}
            readOnly={fixedIdentity}
          />
          <fieldset>
            <legend>{t("agents.scope")}</legend>
            <label>
              <input
                type="radio"
                name="scope"
                checked={scope === "unassigned"}
                onChange={() => setScope("unassigned")}
              />{" "}
              {t("agents.explicitlyUnassigned")}
            </label>
            <label>
              <input
                type="radio"
                name="scope"
                checked={scope === "project"}
                onChange={() => setScope("project")}
              />{" "}
              {t("agents.exactProject")}
            </label>
          </fieldset>
          {scope === "project" && (
            <>
              <label htmlFor="agent-project">
                {t("agents.exactProjectUuid")}
              </label>
              <input
                dir="ltr"
                id="agent-project"
                aria-describedby={describedBy}
                value={project}
                onChange={(event) => setProject(event.target.value.trim())}
              />
            </>
          )}
          {message && (
            <p id="run-form-error" className="field-error" role="alert">
              {formMessage()}
            </p>
          )}
          <button disabled={busy} type="submit">
            {t(busy ? "agents.creating" : "agents.createRun")}
          </button>
        </form>
      </section>
      <section
        className="panel"
        aria-labelledby="run-list"
        aria-busy={state === "loading"}
      >
        <div className="section-heading">
          <h2 id="run-list">{t("agents.runs")}</h2>
          <button
            type="button"
            onClick={refresh}
            disabled={state === "loading"}
          >
            {t("agents.refreshRuns")}
          </button>
        </div>
        <div aria-live="polite">
          {state === "loading" && (
            <p role="status">{t("agents.loadingRuns")}</p>
          )}
          {state === "error" && (
            <p role="alert">{t("agents.runsLoadFailed")}</p>
          )}
          {state === "ready" && runs.length === 0 && (
            <p role="status">{t("agents.noRuns")}</p>
          )}
          {state === "ready" && runs.length > 0 && (
            <ol className="agent-list">
              {runs.map((run) => (
                <li key={run.id}>
                  <h3>
                    <Link to={`/agents/${run.id}`}>
                      <BidiText>{run.goal_summary}</BidiText>
                    </Link>
                  </h3>
                  <p>
                    <span className="status-label">
                      {stateLabel(run.state)}
                    </span>{" "}
                    <span aria-hidden="true">·</span>{" "}
                    <TechnicalText>{run.agent_kind}</TechnicalText>{" "}
                    <TechnicalText>{run.agent_version}</TechnicalText>
                  </p>
                  <p className="chunk-meta">
                    {t("agents.scope")}:{" "}
                    {run.project_id ? (
                      <TechnicalText>{run.project_id}</TechnicalText>
                    ) : (
                      t("agents.explicitlyUnassigned")
                    )}{" "}
                    <span aria-hidden="true">·</span> {t("agents.updated")}{" "}
                    <TechnicalText>
                      {formatDateTime(run.updated_at, language)}
                    </TechnicalText>
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </>
  );
}

export function AgentRunDetail() {
  const { t } = useTranslation();
  const language = activeLanguage();
  const stamp = (value: string | null) =>
    value ? formatDateTime(value, language) : t("agents.notSet");
  const { runId = "" } = useParams();
  const valid = isProjectId(runId);
  const [run, setRun] = useState<AgentRun | null>(null);
  const [plan, setPlan] = useState<AgentPlan | null>(null);
  const [execution, setExecution] = useState<AgentExecution | null>(null);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [state, setState] = useState<
    "loading" | "ready" | "error" | "missing" | "invalid"
  >(valid ? "loading" : "invalid");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const refreshRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const load = useCallback(
    async (controller: AbortController) => {
      const current = await getAgentRun(runId, controller.signal);
      const [currentPlan, currentExecution, currentApprovals] =
        await Promise.all([
          current.state === "created" || current.state === "planning"
            ? Promise.resolve(null)
            : getAgentPlan(runId, controller.signal).catch(() => null),
          getAgentExecution(runId, controller.signal),
          listApprovalRequests(runId, controller.signal),
        ]);
      return { current, currentPlan, currentExecution, currentApprovals };
    },
    [runId],
  );

  useEffect(() => {
    if (!valid) {
      setState("invalid");
      return;
    }
    const controller = new AbortController();
    setState("loading");
    load(controller)
      .then(({ current, currentPlan, currentExecution, currentApprovals }) => {
        setRun(current);
        setPlan(currentPlan);
        setExecution(currentExecution);
        setApprovals(currentApprovals);
        setState("ready");
        window.setTimeout(() => headingRef.current?.focus(), 0);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setState(
            error instanceof AgentRunNotFoundError ? "missing" : "error",
          );
          window.setTimeout(() => headingRef.current?.focus(), 0);
        }
      });
    return () => controller.abort();
  }, [valid, attempt, load]);

  function conflict() {
    setMessage("conflict");
    window.setTimeout(() => refreshRef.current?.focus(), 0);
  }

  async function act(kind: "plan" | "execute" | "cancel") {
    if (!run || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (kind === "plan") {
        const value = await planAgentRun(run.id, run.revision);
        setPlan(value);
        setRun(value.run);
      } else if (kind === "execute") {
        const value = await executeAgentRun(run.id, run.revision);
        setExecution(value);
        setRun(value.run);
      } else {
        setRun(await cancelAgentRun(run.id, run.revision));
      }
      setMessage(
        kind === "plan"
          ? "planningCompleted"
          : kind === "execute"
            ? "executionCompleted"
            : "cancellationCompleted",
      );
      window.setTimeout(() => statusRef.current?.focus(), 0);
    } catch (error) {
      if (error instanceof ApiConflictError) conflict();
      else if (kind === "plan") {
        try {
          const current = await getAgentRun(run.id);
          setRun(current);
          if (current.state === "planning") {
            setMessage("planningInProgress");
          } else if (current.state === "ready") {
            const frozen = await getAgentPlan(run.id);
            setPlan(frozen);
            setRun(frozen.run);
            setMessage("planningCompleted");
          } else if (
            ["failed", "cancelled", "expired"].includes(current.state)
          ) {
            setMessage(`planningEnded.${current.state}`);
          } else {
            setMessage("planningFailed");
          }
        } catch {
          setMessage("planningInterrupted");
        }
      } else if (kind === "execute") {
        try {
          const current = await getAgentExecution(run.id);
          setExecution(current);
          setRun(current.run);
          if (current.run.state === "running") {
            setMessage("executionInProgress");
          } else if (current.run.state === "completed") {
            setMessage("executionCompleted");
          } else if (
            ["failed", "cancelled", "expired"].includes(current.run.state)
          ) {
            setMessage(`executionEnded.${current.run.state}`);
          } else {
            setMessage("executionInterrupted");
          }
        } catch {
          setMessage("executionInterrupted");
        }
      } else setMessage("actionFailed");
    } finally {
      setBusy(false);
    }
  }

  async function review(
    approval: ApprovalRequest,
    decision: "approve" | "reject",
  ) {
    const wording = t("agents.reviewConfirmation", {
      decision: t(decision === "approve" ? "agents.approve" : "agents.reject"),
      actionType: approval.action_type,
      targetType: approval.target_type,
      targetId: approval.target_id,
      targetVersion: approval.target_version,
      risk: approval.risk_classification,
      expires: stamp(approval.expires_at),
      preview: approval.preview,
    });
    if (!window.confirm(wording)) return;
    setBusy(true);
    setMessage("");
    try {
      const updated = await reviewApproval(approval.id, decision);
      setApprovals((items) =>
        items.map((item) => (item.id === updated.id ? updated : item)),
      );
      setMessage(`approvalReviewed.${updated.status}`);
      window.setTimeout(() => statusRef.current?.focus(), 0);
    } catch (error) {
      if (error instanceof ApiConflictError) conflict();
      else setMessage("reviewFailed");
    } finally {
      setBusy(false);
    }
  }

  const stateLabel = (value: string): string => {
    if (value === "created") return t("agents.stateCreated");
    if (value === "planning") return t("agents.statePlanning");
    if (value === "ready") return t("agents.stateReady");
    if (value === "running") return t("agents.stateRunning");
    if (value === "awaiting_approval") return t("agents.stateAwaitingApproval");
    if (value === "completed") return t("agents.stateCompleted");
    if (value === "failed") return t("agents.stateFailed");
    if (value === "cancelled") return t("agents.stateCancelled");
    if (value === "expired") return t("agents.stateExpired");
    return t("agents.stateUnknown");
  };
  const approvalLabel = (value: string): string => {
    if (value === "pending") return t("agents.approvalPending");
    if (value === "approved") return t("agents.approvalApproved");
    if (value === "rejected") return t("agents.approvalRejected");
    if (value === "expired") return t("agents.approvalExpired");
    if (value === "superseded") return t("agents.approvalSuperseded");
    return t("agents.approvalUnknown");
  };
  const messageText = () => {
    if (message.startsWith("planningEnded."))
      return t("agents.planningEnded", {
        state: stateLabel(message.split(".")[1]),
      });
    if (message.startsWith("executionEnded."))
      return t("agents.executionEnded", {
        state: stateLabel(message.split(".")[1]),
      });
    if (message.startsWith("approvalReviewed."))
      return t("agents.approvalReviewed", {
        status: approvalLabel(message.split(".")[1]),
      });
    if (message === "conflict") return t("agents.conflict");
    if (message === "planningCompleted") return t("agents.planningCompleted");
    if (message === "executionCompleted") return t("agents.executionCompleted");
    if (message === "cancellationCompleted")
      return t("agents.cancellationCompleted");
    if (message === "planningInProgress") return t("agents.planningInProgress");
    if (message === "planningFailed") return t("agents.planningFailed");
    if (message === "planningInterrupted")
      return t("agents.planningInterrupted");
    if (message === "executionInProgress")
      return t("agents.executionInProgress");
    if (message === "executionInterrupted")
      return t("agents.executionInterrupted");
    if (message === "reviewFailed") return t("agents.reviewFailed");
    if (message === "actionFailed") return t("agents.actionFailed");
    return "";
  };
  const citations = (numbers: number[]) =>
    numbers.map((number) => `[${number}]`).join(" ");
  const citationIdentity = (citation: {
    entity_type: string;
    entity_id: string;
    version: string;
  }) => (
    <TechnicalText>{`${citation.entity_type} ${citation.entity_id} · ${t("agents.version")} ${citation.version}`}</TechnicalText>
  );

  if (!valid || state === "invalid")
    return (
      <section className="panel">
        <h1>{t("agents.invalidAddress")}</h1>
        <p>{t("agents.malformedIdentifier")}</p>
      </section>
    );
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">{t("agents.detailEyebrow")}</p>
        <h1 ref={headingRef} tabIndex={-1}>
          {run?.goal_summary ? (
            <BidiText>{run.goal_summary}</BidiText>
          ) : (
            t("agents.runFallback")
          )}
        </h1>
      </header>
      <section
        className="panel"
        aria-live="polite"
        aria-busy={state === "loading"}
      >
        {state === "loading" && <p role="status">{t("agents.loadingRun")}</p>}
        {state === "missing" && (
          <>
            <h2>{t("agents.runNotFound")}</h2>
            <p>{t("agents.runMissing")}</p>
            <Link className="back-link" to="/agents">
              {t("agents.back")}
            </Link>
          </>
        )}
        {state === "error" && (
          <>
            <h2>{t("agents.runUnavailable")}</h2>
            <p role="alert">{t("agents.runLoadFailed")}</p>
            <button
              ref={refreshRef}
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
            >
              {t("agents.refreshRun")}
            </button>
          </>
        )}
        {state === "ready" && run && (
          <>
            <div ref={statusRef} tabIndex={-1}>
              <strong>
                {t("agents.state")}: {stateLabel(run.state)}
              </strong>
            </div>
            {message && <p role="status">{messageText()}</p>}
            <div className="actions">
              <button
                ref={refreshRef}
                type="button"
                disabled={busy}
                onClick={() => setAttempt((value) => value + 1)}
              >
                {t("agents.refreshRun")}
              </button>
              {run.state === "created" && (
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => act("plan")}
                >
                  {t("agents.startPlanning")}
                </button>
              )}
              {run.state === "ready" && (
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => act("execute")}
                >
                  {t("agents.startExecution")}
                </button>
              )}
              {cancellable.has(run.state) && (
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => act("cancel")}
                >
                  {t("agents.cancelRun")}
                </button>
              )}
            </div>
            <dl className="detail-list">
              <div>
                <dt>{t("agents.agent")}</dt>
                <dd>
                  <TechnicalText>{run.agent_kind}</TechnicalText>{" "}
                  <span aria-hidden="true">·</span>{" "}
                  <TechnicalText>{run.agent_version}</TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("agents.scope")}</dt>
                <dd>
                  {run.project_id ? (
                    <>
                      {t("agents.exactProject")}{" "}
                      <Link to={`/projects/${run.project_id}`}>
                        <TechnicalText>{run.project_id}</TechnicalText>
                      </Link>
                    </>
                  ) : (
                    t("agents.explicitlyUnassigned")
                  )}
                </dd>
              </div>
              <div>
                <dt>{t("agents.revision")}</dt>
                <dd>
                  <TechnicalText>
                    {formatNumber(run.revision, language)}
                  </TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("agents.policyRegistry")}</dt>
                <dd>
                  <TechnicalText>{run.policy_version}</TechnicalText> /{" "}
                  <TechnicalText>{run.registry_version}</TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("agents.budgets")}</dt>
                <dd>
                  {t("agents.budgetValues", {
                    steps: formatNumber(run.step_budget, language),
                    calls: formatNumber(run.tool_call_budget, language),
                    retries: formatNumber(run.retry_budget, language),
                  })}
                </dd>
              </div>
              <div>
                <dt>{t("agents.deadlines")}</dt>
                <dd>
                  <TechnicalText>{stamp(run.planning_deadline)}</TechnicalText>{" "}
                  / <TechnicalText>{stamp(run.run_deadline)}</TechnicalText>
                </dd>
              </div>
              <div>
                <dt>{t("agents.timestamps")}</dt>
                <dd>
                  {[
                    run.created_at,
                    run.updated_at,
                    run.started_at,
                    run.finished_at,
                  ]
                    .map(stamp)
                    .map((value, index) => (
                      <TechnicalText key={index}>{value}</TechnicalText>
                    ))}
                </dd>
              </div>
              <div>
                <dt>{t("agents.safeStatusCode")}</dt>
                <dd>
                  {run.safe_error_code ? (
                    <TechnicalText>{run.safe_error_code}</TechnicalText>
                  ) : (
                    t("agents.none")
                  )}
                </dd>
              </div>
            </dl>
            <section aria-labelledby="plan-heading">
              <h2 id="plan-heading">{t("agents.planSteps")}</h2>
              {!plan ? (
                <p>{t("agents.noPlan")}</p>
              ) : (
                <ol className="agent-list">
                  {[...plan.steps]
                    .sort((a, b) => a.ordinal - b.ordinal)
                    .map((step) => (
                      <li key={step.ordinal}>
                        <h3>
                          {t("agents.stepHeading", {
                            number: formatNumber(step.ordinal + 1, language),
                          })}
                          : <BidiText>{step.purpose}</BidiText>
                        </h3>
                        <p>
                          <TechnicalText>{step.tool_name}</TechnicalText>{" "}
                          {t("agents.version")}{" "}
                          <TechnicalText>
                            {String(step.tool_version)}
                          </TechnicalText>
                        </p>
                        <details>
                          <summary>{t("agents.boundedInput")}</summary>
                          <pre className="evidence" dir="ltr">
                            {json(step.normalized_input)}
                          </pre>
                          <p>
                            {t("agents.expectedEvidence")}:{" "}
                            {step.expected_evidence.length ? (
                              <BidiText>
                                {formatList(step.expected_evidence, language)}
                              </BidiText>
                            ) : (
                              t("agents.none")
                            )}
                          </p>
                          <p>
                            {t("agents.success")}:{" "}
                            <BidiText>{step.success_condition}</BidiText>
                          </p>
                          <p>
                            {t("agents.stop")}:{" "}
                            <BidiText>{step.stop_condition}</BidiText>
                          </p>
                        </details>
                      </li>
                    ))}
                </ol>
              )}
            </section>
            <section aria-labelledby="execution-heading">
              <h2 id="execution-heading">{t("agents.execution")}</h2>
              {!execution || execution.steps.length === 0 ? (
                <p>{t("agents.noExecution")}</p>
              ) : (
                <ol className="agent-list">
                  {[...execution.steps]
                    .sort((a, b) => a.ordinal - b.ordinal)
                    .map((step) => (
                      <li key={step.ordinal}>
                        <h3>
                          {t("agents.stepHeading", {
                            number: formatNumber(step.ordinal + 1, language),
                          })}
                          : <TechnicalText>{step.status}</TechnicalText>
                        </h3>
                        <p>
                          {step.safe_result_summary ? (
                            <BidiText>{step.safe_result_summary}</BidiText>
                          ) : (
                            t("agents.noSafeSummary")
                          )}
                        </p>
                        {step.safe_error_code && (
                          <p>
                            {t("agents.safeStatusCode")}:{" "}
                            <TechnicalText>
                              {step.safe_error_code}
                            </TechnicalText>
                          </p>
                        )}
                        {step.evidence_references.length > 0 && (
                          <>
                            <h4>{t("agents.evidenceReferences")}</h4>
                            <ul>
                              {step.evidence_references.map(
                                (evidence, index) => (
                                  <li key={index}>
                                    <code dir="ltr">{json(evidence)}</code>
                                  </li>
                                ),
                              )}
                            </ul>
                          </>
                        )}
                      </li>
                    ))}
                </ol>
              )}
            </section>
            {run.agent_kind === "research" && (
              <section aria-labelledby="research-heading">
                <h2 id="research-heading">{t("agents.researchResult")}</h2>
                {!execution?.research_result ? (
                  <p>{t("agents.noResearchResult")}</p>
                ) : (
                  <>
                    <p>
                      <strong>
                        {t("agents.status")}:{" "}
                        {t(
                          execution.research_result.status === "answered"
                            ? "agents.answered"
                            : "agents.insufficient",
                        )}
                      </strong>
                    </p>
                    {execution.research_result.insufficiency && (
                      <p>
                        <BidiText>
                          {execution.research_result.insufficiency}
                        </BidiText>
                      </p>
                    )}
                    {execution.research_result.claims.length > 0 && (
                      <ol className="agent-list">
                        {execution.research_result.claims.map(
                          (claim, index) => (
                            <li key={index}>
                              <p>
                                <BidiText>{claim.text}</BidiText>
                              </p>
                              <p>
                                {t("agents.citations")}:{" "}
                                <TechnicalText>
                                  {citations(claim.citation_numbers)}
                                </TechnicalText>
                              </p>
                            </li>
                          ),
                        )}
                      </ol>
                    )}
                    {execution.research_result.citations.length > 0 && (
                      <ol>
                        {execution.research_result.citations.map((citation) => (
                          <li key={citation.number}>
                            {citationIdentity(citation)}
                          </li>
                        ))}
                      </ol>
                    )}
                  </>
                )}
              </section>
            )}
            {run.agent_kind === "memory_curator" && (
              <section aria-labelledby="curator-heading">
                <h2 id="curator-heading">{t("agents.curatorAdvice")}</h2>
                {!execution?.curator_result ? (
                  <p>{t("agents.noCuratorResult")}</p>
                ) : (
                  <>
                    <h3>{t("agents.advisoryFindings")}</h3>
                    {execution.curator_result.findings.length === 0 ? (
                      <p>{t("agents.noFindings")}</p>
                    ) : (
                      <ol className="agent-list">
                        {execution.curator_result.findings.map(
                          (finding, index) => (
                            <li key={index}>
                              <p>
                                <BidiText>{finding.text}</BidiText>
                              </p>
                              {finding.evidence.map((item) => (
                                <code
                                  key={`${item.entity_type}-${item.entity_id}`}
                                >
                                  {citationIdentity(item)}
                                </code>
                              ))}
                            </li>
                          ),
                        )}
                      </ol>
                    )}
                    <h3>{t("agents.proposedActions")}</h3>
                    {execution.curator_result.proposed_actions.length === 0 ? (
                      <p>{t("agents.noProposedActions")}</p>
                    ) : (
                      <ol>
                        {execution.curator_result.proposed_actions.map(
                          (item) => (
                            <li key={item.approval_id}>
                              <TechnicalText>{`${item.action_type} · Memory ${item.target_id} · ${t("agents.frozenVersion")} ${item.target_version}`}</TechnicalText>
                            </li>
                          ),
                        )}
                      </ol>
                    )}
                  </>
                )}
              </section>
            )}
            {run.agent_kind !== "research" && (
              <section aria-labelledby="approval-heading">
                <h2 id="approval-heading">{t("agents.approvalRequests")}</h2>
                {approvals.length === 0 ? (
                  <p>{t("agents.noApprovals")}</p>
                ) : (
                  <ol className="agent-list">
                    {approvals.map((approval) => (
                      <li key={approval.id}>
                        <h3>
                          <TechnicalText>{approval.action_type}</TechnicalText>{" "}
                          <span aria-hidden="true">·</span>{" "}
                          <span className="status-label">
                            {approvalLabel(approval.status)}
                          </span>
                        </h3>
                        <p>
                          {t("agents.target")}:{" "}
                          <TechnicalText>{`${approval.target_type} ${approval.target_id}`}</TechnicalText>{" "}
                          <span aria-hidden="true">·</span>{" "}
                          {t("agents.frozenVersion")}{" "}
                          <TechnicalText>
                            {approval.target_version}
                          </TechnicalText>
                        </p>
                        <p>
                          {t("agents.risk")}:{" "}
                          <TechnicalText>
                            {approval.risk_classification}
                          </TechnicalText>{" "}
                          <span aria-hidden="true">·</span>{" "}
                          {t("agents.created")}:{" "}
                          <TechnicalText>
                            {stamp(approval.created_at)}
                          </TechnicalText>{" "}
                          <span aria-hidden="true">·</span>{" "}
                          {t("agents.expires")}:{" "}
                          <TechnicalText>
                            {stamp(approval.expires_at)}
                          </TechnicalText>{" "}
                          <span aria-hidden="true">·</span>{" "}
                          {t("agents.reviewed")}:{" "}
                          <TechnicalText>
                            {stamp(approval.reviewed_at)}
                          </TechnicalText>
                        </p>
                        <p className="evidence">
                          <strong>{t("agents.safePreview")}:</strong>{" "}
                          <BidiText>{approval.preview}</BidiText>
                        </p>
                        <details>
                          <summary>{t("agents.normalizedProposal")}</summary>
                          <pre className="evidence" dir="ltr">
                            {json(approval.proposed_input)}
                          </pre>
                          {approval.evidence_references.map(
                            (evidence, index) => (
                              <code dir="ltr" key={index}>
                                {json(evidence)}
                              </code>
                            ),
                          )}
                        </details>
                        {approval.status === "pending" && (
                          <div className="actions">
                            <button
                              disabled={busy}
                              type="button"
                              onClick={() => review(approval, "approve")}
                            >
                              {t("agents.approveExact")}
                            </button>
                            <button
                              disabled={busy}
                              type="button"
                              onClick={() => review(approval, "reject")}
                            >
                              {t("agents.rejectExact")}
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}
            {run.agent_kind === "daily_brief" && (
              <section aria-labelledby="daily-brief-heading">
                <h2 id="daily-brief-heading">{t("agents.dailyBrief")}</h2>
                {!execution?.daily_brief_result ? (
                  <p>{t("agents.noDailyBrief")}</p>
                ) : (
                  <>
                    <p>
                      <strong>
                        {t("agents.status")}:{" "}
                        {t(
                          execution.daily_brief_result.status === "answered"
                            ? "agents.briefAvailable"
                            : "agents.insufficient",
                        )}
                      </strong>
                    </p>
                    {execution.daily_brief_result.insufficiency && (
                      <p>
                        <BidiText>
                          {execution.daily_brief_result.insufficiency}
                        </BidiText>
                      </p>
                    )}
                    {execution.daily_brief_result.claims.length > 0 && (
                      <ol className="agent-list">
                        {execution.daily_brief_result.claims.map(
                          (claim, index) => (
                            <li key={index}>
                              <p>
                                <BidiText>{claim.text}</BidiText>
                              </p>
                              <p>
                                {t("agents.citations")}:{" "}
                                <TechnicalText>
                                  {citations(claim.citation_numbers)}
                                </TechnicalText>
                              </p>
                            </li>
                          ),
                        )}
                      </ol>
                    )}
                    {execution.daily_brief_result.citations.length > 0 && (
                      <ol>
                        {execution.daily_brief_result.citations.map(
                          (citation) => (
                            <li key={citation.number}>
                              {citationIdentity(citation)}
                            </li>
                          ),
                        )}
                      </ol>
                    )}
                  </>
                )}
              </section>
            )}
            {run.agent_kind === "project_watch" && (
              <section aria-labelledby="project-watch-heading">
                <h2 id="project-watch-heading">{t("agents.projectWatch")}</h2>
                {!execution?.project_watch_result ? (
                  <p>{t("agents.noProjectWatch")}</p>
                ) : (
                  <>
                    <p>
                      <strong>
                        {t("agents.status")}:{" "}
                        {t(
                          execution.project_watch_result.status ===
                            "changes_found"
                            ? "agents.changesFound"
                            : "agents.noMeaningfulChange",
                        )}
                      </strong>
                    </p>
                    <p>
                      {t("agents.window")}:{" "}
                      <TechnicalText>
                        {stamp(execution.project_watch_result.window_start)}
                      </TechnicalText>{" "}
                      {t("agents.to")}{" "}
                      <TechnicalText>
                        {stamp(execution.project_watch_result.window_end)}
                      </TechnicalText>
                    </p>
                    {execution.project_watch_result.findings.length > 0 && (
                      <ol className="agent-list">
                        {execution.project_watch_result.findings.map(
                          (finding, index) => (
                            <li key={index}>
                              <p>
                                <BidiText>{finding.text}</BidiText>
                              </p>
                              <p>
                                {t("agents.citations")}:{" "}
                                <TechnicalText>
                                  {citations(finding.citation_numbers)}
                                </TechnicalText>
                              </p>
                            </li>
                          ),
                        )}
                      </ol>
                    )}
                    {execution.project_watch_result.citations.length > 0 && (
                      <ol>
                        {execution.project_watch_result.citations.map(
                          (citation) => (
                            <li key={citation.number}>
                              {citationIdentity(citation)}
                            </li>
                          ),
                        )}
                      </ol>
                    )}
                  </>
                )}
              </section>
            )}
            <Link className="back-link" to="/agents">
              {t("agents.back")}
            </Link>
          </>
        )}
      </section>
    </>
  );
}
