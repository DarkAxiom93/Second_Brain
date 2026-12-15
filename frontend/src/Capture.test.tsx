import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { BrowserRouter, MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { QuickCapture } from "./Capture";
import { editCapture, SafeApiError } from "./api/client";
import { setLanguage } from "./i18n";

const projectId = "11111111-1111-4111-8111-111111111111";
const captureId = "22222222-2222-4222-8222-222222222222";
const sourceId = "33333333-3333-4333-8333-333333333333";
const projects = [{ id: projectId, name: "Alpha", description: null, created_at: "2026-09-01T00:00:00Z", updated_at: "2026-09-01T00:00:00Z" }];
const item = (overrides = {}) => ({ id: captureId, project_id: null, content: "plain note", state: "pending", revision: 1, created_at: "2026-09-19T08:00:00Z", updated_at: "2026-09-19T08:00:00Z", processed_at: null, resulting_source_id: null, ...overrides });
const source = { id: sourceId, source_type: "capture", name: "Capture source", reference: null, checksum: "a".repeat(64), created_at: "2026-09-19T08:00:00Z", updated_at: "2026-09-19T08:00:00Z" };
function response(body: unknown, status = 200): Response { return { ok: status >= 200 && status < 300, status, json: vi.fn().mockResolvedValue(body) } as unknown as Response; }
function body(call: unknown[]) { return JSON.parse((call[1] as RequestInit).body as string) as Record<string, unknown>; }
function inboxFetch(items = [item()], cursor: string | null = null) { return vi.fn(async (url: string) => url.includes("/projects?") ? response(projects) : url.endsWith("/capture-items/query") ? response({ items, next_cursor: cursor }) : url.endsWith("/detail") ? response(items[0]) : response({})); }
function renderInbox(fetchMock = inboxFetch()) { vi.stubGlobal("fetch", fetchMock); return { fetchMock, ...render(<MemoryRouter initialEntries={["/inbox"]}><App /></MemoryRouter>) }; }
afterEach(async () => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); await setLanguage("en"); localStorage.clear(); });

describe("Checkpoint 120 capture UI", () => {
  it("localizes the Hebrew Quick Capture dialog with focus trapping and alert semantics", async () => {
    await setLanguage("he");
    const mixedProject = "פרויקט Alpha / 11111111-1111-4111-8111-111111111111";
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("/projects?")
      ? response([{ ...projects[0], name: mixedProject }])
      : response({ items: [], next_cursor: null })));
    render(<MemoryRouter initialEntries={["/inbox"]}><App /></MemoryRouter>);

    await userEvent.click(screen.getByRole("button", { name: "+ לכידה" }));
    const dialog = screen.getByRole("dialog", { name: "לכידה מהירה" });
    const text = within(dialog).getByLabelText("טקסט הלכידה");
    expect(text).toHaveFocus();
    expect(within(dialog).getByLabelText("היקף מדויק")).toHaveValue("unassigned");
    const projectOption = within(dialog).getByRole("option", { name: mixedProject });
    expect(projectOption).toHaveAttribute("dir", "auto");
    expect(projectOption.textContent).toBe(mixedProject);

    await userEvent.click(within(dialog).getByRole("button", { name: "שמירת הלכידה" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("יש להזין טקסט ללכידה.");
    expect(text).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(within(dialog).getByRole("button", { name: "ביטול" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(dialog).not.toBeInTheDocument();
  });

  it("localizes the Hebrew Inbox while preserving hostile content and exact request values", async () => {
    await setLanguage("he");
    const hostile = '<img src=x onerror="alert(1)"> עברית English 123\u202E.exe';
    const queryBodies: Record<string, unknown>[] = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/projects?")) return response(projects);
      if (url.endsWith("/query")) {
        queryBodies.push(body([url, init!]));
        return response({ items: [item({ content: hostile, revision: 17 })], next_cursor: null });
      }
      if (url.endsWith("/detail")) return response(item({ content: hostile, revision: 17 }));
      return response({});
    });
    renderInbox(fetchMock);

    expect(await screen.findByRole("heading", { name: "תיבת הלכידות" })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "מצב הלכידה" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "ממתינות" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("חיפוש מילולי")).toBeInTheDocument();
    const hostileText = await screen.findByText(hostile);
    expect(hostileText).toHaveAttribute("dir", "auto");
    expect(hostileText.textContent).toBe(hostile);
    expect(document.querySelector("img")).toBeNull();
    expect(queryBodies[0]).toEqual({ scope: { unassigned: true }, states: ["pending"], page_size: 25 });

    await userEvent.click(hostileText.closest("button")!);
    expect(await screen.findByRole("heading", { name: "פרטי הלכידה" })).toBeInTheDocument();
    await userEvent.click(screen.getByText("מטא-נתוני הרשומה"));
    const revision = screen.getByText("17");
    expect(revision).toHaveAttribute("dir", "ltr");
    expect(revision.textContent).toBe("17");
    expect(screen.getByRole("button", { name: "סגירת פרטי הלכידה" })).toBeInTheDocument();
  });

  it("does not report Strict Mode's expected aborted Project request as a load failure", async () => {
    let projectCalls = 0;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      projectCalls += 1;
      if (projectCalls === 1) return new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
      return Promise.resolve(response(projects));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<StrictMode><QuickCapture onClose={vi.fn()} onSuccess={vi.fn()} /></StrictMode>);
    expect(await screen.findByRole("option", { name: "Alpha" })).toBeInTheDocument();
    expect(screen.queryByText(/Projects could not be loaded/)).not.toBeInTheDocument();
  });

  it("provides persistent navigation and an accessible focus-trapped Unassigned modal", async () => {
    const fetchMock = vi.fn(async (url: string) => url.includes("/projects?") ? response(projects) : response({ items: [], next_cursor: null })); vi.stubGlobal("fetch", fetchMock);
    render(<MemoryRouter initialEntries={["/settings"]}><App /></MemoryRouter>); const launcher = screen.getByRole("button", { name: "+ Capture" }); launcher.focus(); await userEvent.click(launcher);
    const dialog = screen.getByRole("dialog", { name: "Quick Capture" }); expect(dialog).toHaveAttribute("aria-modal", "true"); expect(screen.getByLabelText("Capture text")).toHaveFocus(); expect(screen.getByLabelText("Exact scope")).toHaveValue("unassigned"); expect(within(dialog).queryByRole("option", { name: /all projects/i })).not.toBeInTheDocument();
    await userEvent.tab({ shift: true }); expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(); await userEvent.tab(); expect(screen.getByLabelText("Capture text")).toHaveFocus(); await userEvent.tab({ shift: true }); expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(); await userEvent.keyboard("{Escape}"); expect(dialog).not.toBeInTheDocument(); await waitFor(() => expect(launcher).toHaveFocus());
  });

  it("uses an application-local shortcut and ignores editable and composing targets", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("/projects?") ? response(projects) : response({ items: [], next_cursor: null })));
    render(<MemoryRouter initialEntries={["/inbox"]}><App /></MemoryRouter>); await screen.findByLabelText("Lexical search");
    const suppress = (element: HTMLElement) => { element.dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true, shiftKey: true, bubbles: true })); expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); };
    suppress(screen.getByLabelText("Lexical search"));
    const textarea = document.createElement("textarea"); document.body.append(textarea); suppress(textarea);
    const editable = document.createElement("div"); editable.contentEditable = "true"; const child = document.createElement("span"); editable.append(child); document.body.append(editable); suppress(editable); suppress(child); textarea.remove(); editable.remove();
    const composing = new KeyboardEvent("keydown", { key: "c", ctrlKey: true, shiftKey: true, bubbles: true }); Object.defineProperty(composing, "isComposing", { value: true }); document.dispatchEvent(composing); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    (document.activeElement as HTMLElement).blur(); await userEvent.keyboard("{Control>}{Shift>}c{/Shift}{/Control}"); expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("reuses and rotates private idempotency keys by logical submission and announces success after close", async () => {
    const calls: unknown[][] = []; let createCount = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => { if (url.includes("/projects?")) return response(projects); if (url.endsWith("/capture-items")) { calls.push([url, init]); createCount += 1; if (createCount < 4) throw new TypeError("network"); return response(item({ content: "changed", project_id: createCount === 4 ? projectId : null }), 201); } return response({ items: [], next_cursor: null }); }); vi.stubGlobal("fetch", fetchMock);
    render(<MemoryRouter initialEntries={["/inbox"]}><App /></MemoryRouter>); await userEvent.click(screen.getByRole("button", { name: "+ Capture" })); const text = screen.getByLabelText("Capture text"); await userEvent.type(text, "draft"); await userEvent.click(screen.getByRole("button", { name: "Save capture" })); await screen.findByText(/Retry the unchanged/); await userEvent.click(screen.getByRole("button", { name: "Save capture" })); await screen.findByText(/Retry the unchanged/);
    const firstKey = ((calls[0][1] as RequestInit).headers as Record<string,string>)["Idempotency-Key"]; const secondKey = ((calls[1][1] as RequestInit).headers as Record<string,string>)["Idempotency-Key"]; expect(secondKey).toBe(firstKey); expect(document.body).not.toHaveTextContent(firstKey);
    await userEvent.type(text, " changed"); await userEvent.click(screen.getByRole("button", { name: "Save capture" })); await waitFor(() => expect(calls).toHaveLength(3)); const contentKey = ((calls[2][1] as RequestInit).headers as Record<string,string>)["Idempotency-Key"]; expect(contentKey).not.toBe(firstKey);
    await userEvent.selectOptions(within(screen.getByRole("dialog")).getByLabelText("Exact scope"), projectId); await userEvent.click(screen.getByRole("button", { name: "Save capture" })); await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument()); const scopeKey = ((calls[3][1] as RequestInit).headers as Record<string,string>)["Idempotency-Key"]; expect(scopeKey).not.toBe(contentKey); expect(body(calls[3])).toEqual({ content: "draft changed", project_id: projectId }); expect(screen.getByText("Capture saved.")).toBeInTheDocument(); await waitFor(() => expect(screen.getByRole("button", { name: "+ Capture" })).toHaveFocus());
    await userEvent.click(screen.getByRole("button", { name: "+ Capture" })); await userEvent.type(screen.getByLabelText("Capture text"), "next capture"); await userEvent.click(screen.getByRole("button", { name: "Save capture" })); await waitFor(() => expect(calls).toHaveLength(5)); const nextKey = ((calls[4][1] as RequestInit).headers as Record<string,string>)["Idempotency-Key"]; expect(nextKey).not.toBe(scopeKey); expect(localStorage.length).toBe(0); expect(sessionStorage.length).toBe(0);
  });

  it("binds browse/search/pagination to exact scope and does not request on search editing", async () => {
    const { fetchMock } = renderInbox(inboxFetch([item()], "opaque-cursor")); await screen.findByText("plain note"); const baseline = fetchMock.mock.calls.length; await userEvent.type(screen.getByLabelText("Lexical search"), "needle"); expect(fetchMock).toHaveBeenCalledTimes(baseline);
    await userEvent.click(screen.getByRole("button", { name: "Search" })); await waitFor(() => expect(fetchMock.mock.calls.length).toBe(baseline + 1)); const queryCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/capture-items/query")); expect(body(queryCalls.at(-1)!)).toEqual({ scope: { unassigned: true }, states: ["pending"], page_size: 25, query: "needle" });
    await userEvent.click(screen.getByRole("button", { name: "Next page" })); await waitFor(() => expect(fetchMock.mock.calls.length).toBe(baseline + 2)); expect(body(fetchMock.mock.calls.at(-1)!)).toMatchObject({ scope: { unassigned: true }, states: ["pending"], query: "needle", cursor: "opaque-cursor" }); expect(document.body).not.toHaveTextContent("opaque-cursor");
  });

  it("invalidates cursors for scope, state, submitted query, and Clear changes", async () => {
    const requests: Array<{ body: Record<string, unknown>; resolve: (value: Response) => void }> = [];
    const fetchMock = vi.fn((url: string, init?: RequestInit) => url.includes("/projects?") ? Promise.resolve(response(projects)) : new Promise<Response>(resolve => requests.push({ body: body([url, init!]), resolve })));
    renderInbox(fetchMock); await waitFor(() => expect(requests).toHaveLength(1)); await act(async () => requests[0].resolve(response({ items: [item()], next_cursor: "cursor-1" }))); await screen.findByRole("button", { name: "Next page" });
    await userEvent.selectOptions(screen.getByLabelText("Exact scope"), projectId); expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument(); await waitFor(() => expect(requests).toHaveLength(2)); expect(requests[1].body).not.toHaveProperty("cursor"); await act(async () => requests[1].resolve(response({ items: [item({ project_id: projectId })], next_cursor: "cursor-2" }))); await screen.findByRole("button", { name: "Next page" });
    await userEvent.click(screen.getByRole("tab", { name: "Discarded" })); expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument(); await waitFor(() => expect(requests).toHaveLength(3)); expect(requests[2].body).not.toHaveProperty("cursor"); await act(async () => requests[2].resolve(response({ items: [item({ project_id: projectId, state: "discarded" })], next_cursor: "cursor-3" }))); await screen.findByRole("button", { name: "Next page" });
    fireEvent.change(screen.getByLabelText("Lexical search"), { target: { value: "new query" } }); await userEvent.click(screen.getByRole("button", { name: "Search" })); expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument(); await waitFor(() => expect(requests).toHaveLength(4)); expect(requests[3].body).toMatchObject({ query: "new query" }); expect(requests[3].body).not.toHaveProperty("cursor"); await act(async () => requests[3].resolve(response({ items: [], next_cursor: "cursor-4" }))); await screen.findByRole("button", { name: "Next page" });
    await userEvent.click(screen.getByRole("button", { name: "Clear search" })); expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument(); await waitFor(() => expect(requests).toHaveLength(5)); expect(requests[4].body).not.toHaveProperty("query"); expect(requests[4].body).not.toHaveProperty("cursor"); await act(async () => requests[4].resolve(response({ items: [], next_cursor: null }))); expect(await screen.findAllByText("No captures in this exact view.")).toHaveLength(1);
  });

  it("fences an older delayed page so it cannot overwrite a newer exact view", async () => {
    const requests: Array<{ body: Record<string, unknown>; resolve: (value: Response) => void }> = [];
    const fetchMock = vi.fn((url: string, init?: RequestInit) => url.includes("/projects?") ? Promise.resolve(response(projects)) : new Promise<Response>(resolve => requests.push({ body: body([url, init!]), resolve })));
    renderInbox(fetchMock); await waitFor(() => expect(requests).toHaveLength(1)); requests[0].resolve(response({ items: [item({ content: "initial" })], next_cursor: "old-cursor" })); await screen.findByText("initial");
    await userEvent.click(screen.getByRole("button", { name: "Next page" })); await waitFor(() => expect(requests).toHaveLength(2)); await userEvent.selectOptions(screen.getByLabelText("Exact scope"), projectId); await waitFor(() => expect(requests).toHaveLength(3)); requests[2].resolve(response({ items: [item({ project_id: projectId, content: "current project" })], next_cursor: null })); await screen.findByText("current project"); requests[1].resolve(response({ items: [item({ content: "stale page" })], next_cursor: null })); await Promise.resolve(); expect(screen.queryByText("stale page")).not.toBeInTheDocument(); expect(screen.getByText("current project")).toBeInTheDocument();
  });

  it("renders hostile content inert and requires deliberate retry with the authoritative revision", async () => {
    const hostile = `<script>alert(1)</script> [go](javascript:x) \u202e Settings\n${"x".repeat(1200)}`; let patchCalls = 0;
    const revisions: number[] = []; const fetchMock = vi.fn(async (url: string, init?: RequestInit) => { if (url.includes("/projects?")) return response(projects); if (url.endsWith("/query")) return response({ items: [item({ content: hostile })], next_cursor: null }); if (url.endsWith("/detail")) return response(item({ content: hostile })); if ((init?.method) === "PATCH") { patchCalls += 1; revisions.push(body([url, init!]).revision as number); return patchCalls === 1 ? response({ detail: { error: "capture revision conflict", item: item({ content: "authoritative", revision: 2 }) } }, 409) : response(item({ content: "retried", revision: 3 })); } return response({}); }); renderInbox(fetchMock); const open = await screen.findByRole("button", { name: new RegExp("script") }); await userEvent.click(open); expect(document.querySelector("script")).toBeNull(); expect(screen.queryByRole("link", { name: "go" })).not.toBeInTheDocument();
    const edit = screen.getByLabelText("Plain text"); await userEvent.clear(edit); await userEvent.type(edit, "stale change"); await userEvent.click(screen.getByRole("button", { name: "Save changes" })); expect(await screen.findByText(/item changed; refreshed/i)).toBeInTheDocument(); expect(screen.getAllByText("authoritative").length).toBeGreaterThan(0); expect(patchCalls).toBe(1); await userEvent.click(screen.getByRole("button", { name: "Save changes" })); await waitFor(() => expect(patchCalls).toBe(2)); expect(revisions).toEqual([1, 2]);
  });

  it("contains the complete hostile rendering corpus without execution navigation or control spoofing", async () => {
    const hostile = `<script>globalThis.cp121=true</script><svg onload="globalThis.cp121=true"></svg> [markdown](javascript:alert(1)) data:text/html,boom \u202eSettings\u202c cÐ¾nfusable\nline two\t${"x".repeat(4000)}`;
    const fetchMock = vi.fn(async (url: string) => url.includes("/projects?") ? response(projects) : url.endsWith("/query") ? response({ items: [item({ content: hostile })], next_cursor: null }) : response(item({ content: hostile })));
    renderInbox(fetchMock);
    const open = await screen.findByRole("button", { name: /script/ });
    const text = open.querySelector(".hostile-text");
    expect(text).toHaveTextContent(hostile, { normalizeWhitespace: false });
    expect(text).toHaveAttribute("dir", "auto");
    expect(document.querySelector("script, svg")).toBeNull();
    expect(screen.queryByRole("link", { name: /markdown|javascript|data/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Settings" })).not.toBeInTheDocument();
    await userEvent.click(open);
    const detail = await screen.findByRole("heading", { name: "Capture detail" });
    expect(detail).toBeInTheDocument();
    const detailText = detail.closest("section")!.querySelector(".hostile-text")!;
    expect(detailText.textContent).toBe(hostile);
    expect(detailText).toHaveClass("hostile-text");
    expect(detailText).toHaveAttribute("dir", "auto");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("uses the scoped resolver before showing a processed Source and never fetches it unscoped", async () => {
    const processed = item({ state: "processed", revision: 2, processed_at: "2026-09-19T09:00:00Z", resulting_source_id: sourceId }); const urls: string[] = []; vi.stubGlobal("confirm", vi.fn(() => true));
    const fetchMock = vi.fn(async (url: string) => { urls.push(url); if (url.includes("/projects?")) return response(projects); if (url.endsWith("/query")) return response({ items: [processed], next_cursor: null }); if (url.endsWith("/detail")) return response(processed); if (url.endsWith("/source")) return response(source); if (url.endsWith("/extraction-configuration")) return response({ provider: "fake", model: "fake-model", prompt_version: "v1", locally_configured: true, provider_verified: false, timeout_seconds: 60, timeout_min_exclusive: 0, timeout_max_inclusive: 300 }); if (url.endsWith("/memory-proposals")) return new Promise<Response>(() => undefined); return response({}, 404); }); renderInbox(fetchMock); await userEvent.click(await screen.findByRole("tab", { name: "Processed" })); await userEvent.click(await screen.findByRole("button", { name: /plain note/ })); await userEvent.click(screen.getByRole("button", { name: "Reopen scoped Source" })); expect(await screen.findByRole("heading", { name: "Authorized Source" })).toBeInTheDocument();
    const resolverCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith(`/capture-items/${captureId}/source`))!; expect(body(resolverCall)).toEqual({ scope: { unassigned: true } }); expect(urls.some(url => url.includes(`/sources/${sourceId}`))).toBe(false);
    for (const name of ["Save changes", "Move capture", "Discard", "Restore", "Convert to Source"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Generate proposals" })); const generationCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/memory-proposals"))!; expect(body(generationCall)).toMatchObject({ project_id: null }); expect(body(generationCall).operation_id).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it("restores Inbox history without leaking stale Project scope or bypassing scoped Source resolution", async () => {
    const processed = item({ project_id: projectId, state: "processed", revision: 2, processed_at: "2026-09-19T09:00:00Z", resulting_source_id: sourceId });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/projects?")) return response(projects);
      if (url.endsWith("/query")) {
        const request = body([url, init!]);
        const scope = request.scope as Record<string, unknown>;
        const states = request.states as string[];
        return response({ items: scope.project_id === projectId && states[0] === "processed" ? [processed] : [], next_cursor: null });
      }
      if (url.endsWith("/detail")) return response(processed);
      if (url.endsWith("/source")) return response(source);
      return response({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    window.history.replaceState(null, "", "/inbox");
    render(<BrowserRouter><App /></BrowserRouter>);

    await userEvent.selectOptions(await screen.findByLabelText("Exact scope"), projectId);
    await userEvent.click(screen.getByRole("tab", { name: "Processed" }));
    await userEvent.click(await screen.findByRole("button", { name: /plain note/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reopen scoped Source" }));
    expect(await screen.findByRole("heading", { name: "Authorized Source" })).toBeInTheDocument();
    const resolverCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith(`/capture-items/${captureId}/source`));
    expect(resolverCalls()).toHaveLength(1);
    expect(body(resolverCalls()[0]!)).toEqual({ scope: { project_id: projectId } });

    await userEvent.click(screen.getByRole("link", { name: "Projects" }));
    expect(await screen.findByRole("heading", { name: "Projects" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/projects");
    act(() => window.history.back());
    expect(await screen.findByRole("heading", { name: "Capture Inbox" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/inbox");
    expect(screen.getByLabelText("Exact scope")).toHaveValue("unassigned");
    expect(screen.queryByRole("button", { name: /plain note/ })).not.toBeInTheDocument();
    const queryCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/capture-items/query"));
    expect(body(queryCalls.at(-1)!)).toMatchObject({ scope: { unassigned: true }, states: ["pending"] });
    expect(resolverCalls()).toHaveLength(1);

    act(() => window.history.forward());
    expect(await screen.findByRole("heading", { name: "Projects" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/projects");
    expect(fetchMock.mock.calls.filter(([url, init]) => String(url).endsWith("/convert-to-source") || init?.method === "PATCH")).toHaveLength(0);
  });

  it("sends observed revision and exact scope for reassign, discard, restore, and conversion", async () => {
    let viewState: "pending" | "discarded" = "pending"; const actionCalls: Array<[string, RequestInit]> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/projects?")) return response(projects);
      if (url.endsWith("/query")) { const requested = body([url, init!]).scope as Record<string, unknown>; return response({ items: [item({ state: viewState, project_id: requested.project_id ?? null })], next_cursor: null }); }
      if (url.endsWith("/detail")) { const requested = body([url, init!]).scope as Record<string, unknown>; return response(item({ state: viewState, project_id: requested.project_id ?? null })); }
      actionCalls.push([url, init!]);
      if (init?.method === "PATCH") return response(item({ content: "edited", revision: 2 }));
      if (url.endsWith("/reassign")) return response(item({ project_id: projectId, revision: 2 }));
      if (url.endsWith("/discard")) return response(item({ project_id: projectId, state: "discarded", revision: 2 }));
      if (url.endsWith("/restore")) return response(item({ project_id: projectId, state: "pending", revision: 2 }));
      if (url.endsWith("/convert-to-source")) return response({ capture: item({ project_id: projectId, state: "processed", revision: 2, processed_at: "2026-09-19T09:00:00Z", resulting_source_id: sourceId }), source });
      return response({});
    });
    renderInbox(fetchMock); await userEvent.click(await screen.findByRole("button", { name: /plain note/ })); await userEvent.clear(screen.getByLabelText("Plain text")); await userEvent.type(screen.getByLabelText("Plain text"), "edited"); await userEvent.click(screen.getByRole("button", { name: "Save changes" })); await waitFor(() => expect(actionCalls).toHaveLength(1)); expect(actionCalls[0][0]).toContain(`/capture-items/${captureId}`); expect(actionCalls[0][1].method).toBe("PATCH"); expect(body(actionCalls[0])).toEqual({ scope: { unassigned: true }, revision: 1, content: "edited" });
    await userEvent.selectOptions(screen.getByLabelText("Move to Project or Unassigned"), projectId); await userEvent.click(screen.getByRole("button", { name: "Move capture" })); await waitFor(() => expect(actionCalls).toHaveLength(2)); expect(body(actionCalls[1])).toEqual({ scope: { unassigned: true }, target_scope: { project_id: projectId }, revision: 2 }); expect(screen.queryByRole("heading", { name: "Capture detail" })).not.toBeInTheDocument();
    viewState = "pending"; await userEvent.selectOptions(screen.getByLabelText("Exact scope"), projectId); await userEvent.click(await screen.findByRole("button", { name: /plain note/ })); await userEvent.click(screen.getByRole("button", { name: "Discard capture" })); await waitFor(() => expect(actionCalls).toHaveLength(3)); expect(body(actionCalls[2])).toMatchObject({ scope: { project_id: projectId }, revision: 1 });
    viewState = "discarded"; await userEvent.click(screen.getByRole("tab", { name: "Discarded" })); await userEvent.click(await screen.findByRole("button", { name: /plain note/ })); await userEvent.click(screen.getByRole("button", { name: "Restore" })); await waitFor(() => expect(actionCalls).toHaveLength(4)); expect(body(actionCalls[3])).toMatchObject({ scope: { project_id: projectId }, revision: 1 });
    viewState = "pending"; await userEvent.click(screen.getByRole("tab", { name: "Pending" })); await userEvent.click(await screen.findByRole("button", { name: /plain note/ })); await userEvent.click(screen.getByRole("button", { name: "Convert to Source" })); await screen.findByRole("heading", { name: "Authorized Source" }); expect(body(actionCalls[4])).toMatchObject({ scope: { project_id: projectId }, revision: 1 });
  });

  it.each([
    ["invalid state", { state: "unknown" }],
    ["empty content", { content: "   " }],
    ["oversized content", { content: "x".repeat(8001) }],
    ["invalid scalar", { content: "bad\ud800" }],
    ["NUL content", { content: "bad\u0000content" }],
    ["carriage-return content", { content: "bad\rcontent" }],
    ["CRLF content", { content: "bad\r\ncontent" }],
    ["processed without provenance", { state: "processed", processed_at: null, resulting_source_id: null }],
    ["pending with provenance", { processed_at: "2026-09-19T09:00:00Z", resulting_source_id: sourceId }],
    ["discarded with provenance", { state: "discarded", processed_at: "2026-09-19T09:00:00Z", resulting_source_id: sourceId }],
    ["invalid identity fields", { id: "not-a-uuid", revision: 0, updated_at: "not-a-time" }],
  ])("rejects malformed authoritative conflict data: %s", async (_name, overrides) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ detail: { error: "capture revision conflict", item: item(overrides) } }, 409)));
    await expect(editCapture(captureId, { unassigned: true }, 1, "change")).rejects.toBeInstanceOf(SafeApiError);
  });

  it("keeps visible Capture state unchanged for NUL, CR, and CRLF conflict projections", async () => {
    const malformed = ["bad\u0000content", "bad\rcontent", "bad\r\ncontent"]; let patch = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => { if (url.includes("/projects?")) return response(projects); if (url.endsWith("/query")) return response({ items: [item()], next_cursor: null }); if (url.endsWith("/detail")) return response(item()); if (init?.method === "PATCH") return response({ detail: { error: "capture revision conflict", item: item({ content: malformed[patch++]!, revision: 2 }) } }, 409); return response({}); });
    renderInbox(fetchMock); await userEvent.click(await screen.findByRole("button", { name: /plain note/ }));
    await userEvent.click(screen.getByText("Record metadata"));
    for (const [index, content] of malformed.entries()) { await userEvent.click(screen.getByRole("button", { name: "Save changes" })); await waitFor(() => expect(patch).toBe(index + 1)); expect(screen.getByText("The action could not be completed.")).toBeInTheDocument(); expect(screen.getAllByText("plain note").length).toBeGreaterThan(0); expect(screen.queryByText(content)).not.toBeInTheDocument(); expect(screen.getByText("Revision").nextElementSibling).toHaveTextContent("1"); }
    expect(patch).toBe(3);
  });

  it("uses no polling interval or browser persistence during Inbox operation", async () => {
    const interval = vi.spyOn(window, "setInterval"); renderInbox(); await act(async () => { await Promise.resolve(); await Promise.resolve(); }); expect(screen.getByText("plain note")).toBeInTheDocument(); expect(interval).not.toHaveBeenCalled(); expect(localStorage.length).toBe(0); expect(sessionStorage.length).toBe(0);
  });

  it("drives the joined CP122 Quick Capture, Inbox lifecycle, conflict, conversion, and scoped reopen journey", async () => {
    const hostile = `<script>cp122()</script> [link](javascript:x) \u202eSettings\u202c\n${"x".repeat(200)}`;
    let current = item({ content: hostile }); let editCalls = 0; let cursorUsed = false;
    const urls: string[] = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      urls.push(url);
      if (url.includes("/projects?")) return response(projects);
      if (url.endsWith("/capture-items")) { current = item({ content: hostile }); return response(current, 201); }
      if (url.endsWith("/query")) { const request = body([url, init!]); if (request.cursor) cursorUsed = true; const requestedScope = request.scope as Record<string, unknown>; const requestedState = (request.states as string[])[0]; const visible = requestedState === current.state && (requestedScope.project_id ?? null) === current.project_id; return response({ items: visible ? [current] : [], next_cursor: !request.cursor && !request.query ? "cp122-opaque" : null }); }
      if (url.endsWith("/detail")) return response(current);
      if (init?.method === "PATCH") { editCalls += 1; if (editCalls === 1) { current = item({ content: hostile + " authoritative", revision: 2 }); return response({ detail: { error: "capture revision conflict", item: current } }, 409); } current = item({ content: hostile + " edited", revision: 3 }); return response(current); }
      if (url.endsWith("/reassign")) { current = item({ content: hostile + " edited", project_id: projectId, revision: 4 }); return response(current); }
      if (url.endsWith("/discard")) { current = item({ content: hostile + " edited", project_id: projectId, state: "discarded", revision: 5 }); return response(current); }
      if (url.endsWith("/restore")) { current = item({ content: hostile + " edited", project_id: projectId, revision: 6 }); return response(current); }
      if (url.endsWith("/convert-to-source")) { current = item({ content: hostile + " edited", project_id: projectId, state: "processed", revision: 7, processed_at: "2026-09-19T09:00:00Z", resulting_source_id: sourceId }); return response({ capture: current, source }); }
      if (url.endsWith("/source")) return response(source);
      return response({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<MemoryRouter initialEntries={["/inbox"]}><App /></MemoryRouter>);
    const launcher = screen.getByRole("button", { name: "+ Capture" });
    await userEvent.click(launcher); expect(within(screen.getByRole("dialog")).getByLabelText("Exact scope")).toHaveValue("unassigned");
    fireEvent.change(screen.getByLabelText("Capture text"), { target: { value: hostile } }); await userEvent.click(screen.getByRole("button", { name: "Save capture" }));
    await waitFor(() => expect(launcher).toHaveFocus()); expect(screen.getByText("Capture saved.")).toBeInTheDocument();
    await screen.findByRole("button", { name: /script/ }); expect(document.querySelector("script")).toBeNull(); expect(screen.queryByRole("link", { name: "link" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Lexical search"), { target: { value: "script" } }); await userEvent.click(screen.getByRole("button", { name: "Search" })); await screen.findByRole("button", { name: /script/ }); await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    await userEvent.click(await screen.findByRole("button", { name: "Next page" })); await waitFor(() => expect(cursorUsed).toBe(true));
    await userEvent.click(await screen.findByRole("button", { name: /script/ })); const edit = screen.getByLabelText("Plain text"); fireEvent.change(edit, { target: { value: hostile + " edited" } }); await userEvent.click(screen.getByRole("button", { name: "Save changes" })); expect(await screen.findByText(/item changed; refreshed/i)).toBeInTheDocument(); fireEvent.change(edit, { target: { value: hostile + " edited" } }); await userEvent.click(screen.getByRole("button", { name: "Save changes" })); await waitFor(() => expect(editCalls).toBe(2));
    await userEvent.selectOptions(screen.getByLabelText("Move to Project or Unassigned"), projectId); await userEvent.click(screen.getByRole("button", { name: "Move capture" })); await userEvent.selectOptions(screen.getByLabelText("Exact scope"), projectId);
    await userEvent.click(await screen.findByRole("button", { name: /script/ })); await userEvent.click(screen.getByRole("button", { name: "Discard capture" })); await userEvent.click(screen.getByRole("tab", { name: "Discarded" })); await userEvent.click(await screen.findByRole("button", { name: /script/ })); await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    await userEvent.click(screen.getByRole("tab", { name: "Pending" })); await userEvent.click(await screen.findByRole("button", { name: /script/ })); await userEvent.click(screen.getByRole("button", { name: "Convert to Source" })); expect(await screen.findByRole("heading", { name: "Authorized Source" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Processed" })); await userEvent.click(await screen.findByRole("button", { name: /script/ })); await userEvent.click(screen.getByRole("button", { name: "Reopen scoped Source" }));
    expect(urls.some(url => url.endsWith(`/capture-items/${captureId}/source`))).toBe(true); expect(urls.some(url => url.includes(`/sources/${sourceId}`))).toBe(false); expect(localStorage.length).toBe(0); expect(sessionStorage.length).toBe(0); expect(document.body).not.toHaveTextContent("cp122-opaque");
  });
});
