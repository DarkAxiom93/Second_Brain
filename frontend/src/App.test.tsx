import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "./App";
import { setLanguage } from "./i18n";

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

function renderAt(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const sourceId = "33333333-3333-4333-8333-333333333333";
const captureId = "22222222-2222-4222-8222-222222222222";
const source = { id: sourceId, source_type: "capture", name: "Encoded Source", reference: null, checksum: "a".repeat(64), created_at: "2026-09-19T08:00:00Z", updated_at: "2026-09-19T08:00:00Z" };

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await setLanguage("en");
});

describe("application shell", () => {
  it("renders the grouped shell and every primary area", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    renderAt();
    expect(screen.getByText("Second Brain")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    for (const name of ["Home", "Inbox", "Knowledge", "Projects", "Search & Ask", "Tools", "Settings"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
  });

  it("localizes shared shell controls in Hebrew while preserving technical shortcut bytes", async () => {
    await setLanguage("he");
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    renderAt();

    expect(document.documentElement).toHaveAttribute("lang", "he");
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("navigation", { name: "ניווט ראשי" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "בית" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "חיפוש ושאלה" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "+ לכידה" })).toHaveLength(2);
    expect(screen.getByText("Ctrl K")).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("Ctrl K")).toHaveTextContent("Ctrl K");

    await userEvent.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog", { name: "לוח פקודות" })).toBeInTheDocument();
    expect(screen.getByLabelText("חיפוש פקודות")).toHaveFocus();
    expect(screen.getByText("Esc")).toHaveAttribute("dir", "ltr");
  });

  it("opens the functional Settings dashboard", () => {
    const fetchMock = vi.fn(() => new Promise(() => undefined));
    vi.stubGlobal("fetch", fetchMock); renderAt("/settings");
    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByText("System diagnostics")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("opens functional Answers without requesting before submission", () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); renderAt("/answers");
    expect(screen.getByRole("heading", { name: "Ask a question" })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opens the Agent route from its keyboard-operable active navigation link", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse([])));
    renderAt("/agents");
    const link = screen.getByRole("link", { name: "Tools" });
    expect(link).toHaveClass("active");
    link.focus();
    expect(link).toHaveFocus();
    expect(await screen.findByRole("heading", { name: "Agent Runs" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Create a Run" })).toBeInTheDocument();
  });

  it("opens functional Search without requesting before submission", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/search");
    expect(screen.getByRole("heading", { name: "Search Memories" })).toBeInTheDocument();
    expect(screen.getByText(/Editing fields does not run a request/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opens the functional Memories browser", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/memories");
    expect(await screen.findByText("No Memories match these filters.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/memories?limit=20&offset=0", expect.anything());
  });

  it("opens the functional proposal queue", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal("fetch", fetchMock); renderAt("/proposals");
    expect(await screen.findByText("No proposals match these filters.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/memory-proposals?review_status=pending&limit=20&offset=0", expect.anything());
  });

  it("opens the functional Sources screen from navigation", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse([])));
    renderAt();
    await userEvent.click(screen.getByRole("link", { name: "Sources" }));
    expect(await screen.findByRole("heading", { name: "Source library" })).toBeInTheDocument();
    expect(screen.queryByText(/later user-interface checkpoint/i)).not.toBeInTheDocument();
  });

  it("renders Not Found for an unknown route without contacting the backend", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/not-a-real-page");
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("localizes the not-found focus target without rewriting the status code", async () => {
    await setLanguage("he");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/not-a-real-page");
    expect(screen.getByRole("heading", { name: "הדף לא נמצא" })).toBeInTheDocument();
    const code = screen.getByText("404");
    expect(code).toHaveAttribute("dir", "ltr");
    expect(code.textContent).toBe("404");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("decodes a percent-encoded canonical Source UUID before exact API requests", async () => {
    const fetchMock = vi.fn(async (url: string) => url === `/api/sources/${sourceId}` ? jsonResponse(source) : jsonResponse([]));
    vi.stubGlobal("fetch", fetchMock);
    renderAt(`/sources/%33${sourceId.slice(1)}`);
    expect(await screen.findByRole("heading", { name: "Encoded Source" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `/api/sources/${sourceId}`,
      `/api/sources/${sourceId}/memories?limit=100&offset=0`,
      `/api/sources/${sourceId}/documents?limit=20&offset=0`,
    ]);
  });

  it.each([
    ["malformed percent encoding", "/sources/%E0%A4%A"],
    ["an encoded path separator", "/sources/%2Fprojects"],
    ["a double-encoded UUID", `/sources/%2533${sourceId.slice(1)}`],
    ["a malformed identifier", "/sources/not-a-source-id"],
  ])("rejects %s before any API request", (_case, path) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderAt(path);
    expect(screen.getByRole("heading", { name: "Invalid source address" })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("submits a substituted entity UUID only to Source APIs and honors authoritative not-found", async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => ({ ok: false, status: 404, json: vi.fn().mockResolvedValue({}) } as unknown as Response));
    vi.stubGlobal("fetch", fetchMock);
    renderAt(`/sources/${captureId}`);
    expect(await screen.findByRole("heading", { name: "Source not found" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      `/api/sources/${captureId}`,
      `/api/sources/${captureId}/memories?limit=100&offset=0`,
      `/api/sources/${captureId}/documents?limit=20&offset=0`,
    ]);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/capture-items/"))).toBe(false);
  });

  it("opens the navigation-only command palette with Ctrl+K and preserves direct routes", async () => {
    vi.stubGlobal("fetch", vi.fn());
    renderAt("/answers");
    await userEvent.keyboard("{Control>}k{/Control}");
    const dialog = screen.getByRole("dialog", { name: "Command palette" });
    expect(screen.getByLabelText("Search commands")).toHaveFocus();
    expect(dialog).toHaveTextContent("nothing runs automatically");
    expect(dialog).not.toHaveTextContent("/projects");
    await userEvent.type(screen.getByLabelText("Search commands"), "projects");
    await userEvent.click(screen.getByRole("button", { name: /Projects/ }));
    expect(screen.getByRole("heading", { name: "Projects" })).toBeInTheDocument();
  });

  it("supports collapsible navigation and explicit light and dark themes", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    renderAt("/settings");
    await userEvent.click(screen.getByRole("button", { name: "Collapse navigation" }));
    expect(screen.getByRole("button", { name: "Expand navigation" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /theme/ }));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("collapses navigation groups independently while keeping the active group open", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    renderAt("/settings");
    expect(screen.getByRole("link", { name: "Sources" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Collapse Knowledge" }));
    expect(screen.queryByRole("link", { name: "Sources" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Notifications" })).toBeInTheDocument();

    cleanup();
    renderAt("/sources");
    await userEvent.click(screen.getByRole("button", { name: "Collapse Knowledge" }));
    expect(screen.getByRole("link", { name: "Sources" })).toBeInTheDocument();
  });

  it("gives compact navigation accessible labels including the current child", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse([])));
    renderAt("/automations");
    await userEvent.click(screen.getByRole("button", { name: "Collapse navigation" }));
    expect(screen.getByRole("link", { name: "Tools: Automations" })).toHaveClass("active");
    expect(screen.getByRole("button", { name: "Quick switch" })).toHaveAttribute(
      "data-tooltip",
      "Quick switch (Ctrl+K)",
    );
  });
});

describe("home workspace", () => {
  it("shows loading and requests health and readiness", () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>(
      () => new Promise(() => undefined),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    expect(screen.getByText("Checking local services…")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/health",
      "/api/ready",
      "/api/projects?limit=100&offset=0",
      "/api/automation-notifications?limit=50&offset=0&unread_only=true",
      "/api/capture-items/query",
    ]);
  });

  it("renders successful responses safely and does not poll", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ status: "ok" }))
      .mockResolvedValueOnce(jsonResponse({ status: "ready" }))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ items: [], next_cursor: null }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    expect(await screen.findByText("Local services are ready")).toBeInTheDocument();
    expect(screen.getByText("Healthy")).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    await new Promise((resolve) => window.setTimeout(resolve, 30));
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("localizes the Hebrew Home states while preserving hostile dynamic and technical values", async () => {
    await setLanguage("he");
    const projectName = "פרויקט English / 11111111-1111-4111-8111-111111111111";
    const projectDescription = "C:\\Users\\אבג\\notes.txt";
    const captureText = '<img src=x onerror="alert(1)"> עברית English 123\u202E.exe';
    const notificationTitle = "התראה provider/model-v1 987";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ status: "ok" }))
      .mockResolvedValueOnce(jsonResponse({ status: "ready" }))
      .mockResolvedValueOnce(jsonResponse([{
        id: "11111111-1111-4111-8111-111111111111",
        name: projectName,
        description: projectDescription,
        created_at: "2026-12-06T10:00:00Z",
        updated_at: "2026-12-06T10:00:00Z",
      }]))
      .mockResolvedValueOnce(jsonResponse([{
        id: "22222222-2222-4222-8222-222222222222",
        automation_id: "33333333-3333-4333-8333-333333333333",
        occurrence_id: null,
        agent_run_id: null,
        event_kind: "occurrence_failed",
        severity: "warning",
        title: notificationTitle,
        body: "unchanged backend body",
        read_at: null,
        created_at: "2026-12-06T10:00:00Z",
      }]))
      .mockResolvedValueOnce(jsonResponse({
        items: [{
          id: "44444444-4444-4444-8444-444444444444",
          project_id: null,
          content: captureText,
          state: "pending",
          revision: 1,
          created_at: "2026-12-06T10:00:00Z",
          updated_at: "2026-12-06T10:00:00Z",
          processed_at: null,
          resulting_source_id: null,
        }],
        next_cursor: null,
      }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt();

    expect(await screen.findByText("השירותים המקומיים מוכנים")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "טוב לראות אותך." })).toBeInTheDocument();
    expect(screen.getByLabelText("פרויקט או ללא שיוך")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "לכידות ממתינות" })).toBeInTheDocument();
    expect(screen.getByText(captureText)).toHaveAttribute("dir", "auto");
    for (const projectNameNode of screen.getAllByText(projectName)) {
      expect(projectNameNode).toHaveAttribute("dir", "auto");
      expect(projectNameNode.textContent).toBe(projectName);
    }
    expect(screen.getByText(projectDescription)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(notificationTitle)).toHaveAttribute("dir", "auto");
    const severity = screen.getByText("warning");
    expect(severity).toHaveAttribute("dir", "ltr");
    expect(severity.textContent).toBe("warning");
    expect(document.querySelector("img")).toBeNull();
    expect(document.body.textContent).toContain(captureText);
  });

  it("shows a generic safe failure without sensitive response details", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ detail: "postgresql://admin:secret@internal-db/db" }, false),
      )
      .mockRejectedValueOnce(new Error("internal host 10.0.0.9"))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ items: [], next_cursor: null }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    expect(await screen.findByText(/unable to confirm local services/i)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("secret");
    expect(document.body).not.toHaveTextContent("10.0.0.9");
    expect(document.body).not.toHaveTextContent("postgresql");
  });

  it("performs new requests when Retry is activated", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, false))
      .mockResolvedValueOnce(jsonResponse({}, false))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ items: [], next_cursor: null }))
      .mockResolvedValueOnce(jsonResponse({ status: "ok" }))
      .mockResolvedValueOnce(jsonResponse({ status: "ready" }))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ items: [], next_cursor: null }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    await userEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Local services are ready")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(10);
  });

  it("rejects a malformed success response as a safe client error", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ status: "ok", internalHost: "private.example" }),
      )
      .mockResolvedValueOnce(jsonResponse({ status: "ready" }))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ items: [], next_cursor: null }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    await waitFor(() =>
      expect(screen.getByText(/unable to confirm local services/i)).toBeInTheDocument(),
    );
    expect(document.body).not.toHaveTextContent("private.example");
  });

  it("shows real project values without repeated placeholder descriptions", async () => {
    const longName = "A deliberately long project name that remains fully available";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ status: "ok" }))
      .mockResolvedValueOnce(jsonResponse({ status: "ready" }))
      .mockResolvedValueOnce(jsonResponse([
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: longName,
          description: null,
          created_at: "2026-12-06T10:00:00Z",
          updated_at: "2026-12-06T10:00:00Z",
        },
      ]))
      .mockResolvedValueOnce(jsonResponse([]))
      .mockResolvedValueOnce(jsonResponse({ items: [], next_cursor: null }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    const project = await screen.findByRole("link", { name: longName });
    expect(project).toHaveAttribute("title", longName);
    expect(screen.queryByText("No description")).not.toBeInTheDocument();
  });

  it("keeps Home previews bounded to the exact context and isolates partial failures", async () => {
    const projectId = "11111111-1111-4111-8111-111111111111";
    const fetchMock = vi.fn((...args: [RequestInfo | URL, RequestInit?]) => {
      const [input] = args;
      const url = String(input);
      if (url.endsWith("/health")) return Promise.resolve(jsonResponse({ status: "ok" }));
      if (url.endsWith("/ready")) return Promise.resolve(jsonResponse({ status: "ready" }));
      if (url.includes("/projects?")) return Promise.resolve(jsonResponse([{ id: projectId, name: "Alpha", description: null, created_at: "2026-12-06T10:00:00Z", updated_at: "2026-12-06T10:00:00Z" }]));
      if (url.includes("automation-notifications")) return Promise.reject(new Error("unavailable"));
      if (url.endsWith("/capture-items/query")) return Promise.resolve(jsonResponse({ items: [], next_cursor: null }));
      if (url.includes("/memory-proposals?")) return Promise.resolve(jsonResponse([]));
      return Promise.resolve(jsonResponse({}, false));
    });
    vi.stubGlobal("fetch", fetchMock); renderAt();
    expect(await screen.findByText("Notifications are unavailable.")).toBeInTheDocument();
    expect(screen.getByText("No pending captures in this context.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/memory-proposals?"))).toBe(false);
    const captureCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/capture-items/query"));
    expect(JSON.parse(String((captureCall?.[1] as RequestInit).body))).toMatchObject({ scope: { unassigned: true }, states: ["pending"], page_size: 3 });
    await userEvent.selectOptions(screen.getByLabelText("Project or Unassigned"), projectId);
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`review_status=pending&limit=3&offset=0&project_id=${projectId}`))).toBe(true));
    expect(screen.getByText("No pending proposals on this loaded page.")).toBeInTheDocument();
  });

  it("fences a delayed Home response after the exact context changes", async () => {
    const projectId = "11111111-1111-4111-8111-111111111111"; let resolveOld!: (value: Response) => void; let captureCalls = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL) => { const url = String(input); if (url.endsWith("/health")) return Promise.resolve(jsonResponse({ status: "ok" })); if (url.endsWith("/ready")) return Promise.resolve(jsonResponse({ status: "ready" })); if (url.includes("/projects?")) return Promise.resolve(jsonResponse([{ id: projectId, name: "Alpha", description: null, created_at: "2026-12-06T10:00:00Z", updated_at: "2026-12-06T10:00:00Z" }])); if (url.includes("automation-notifications")) return Promise.resolve(jsonResponse([])); if (url.endsWith("/capture-items/query")) { captureCalls += 1; return captureCalls === 1 ? new Promise<Response>(resolve => { resolveOld = resolve; }) : Promise.resolve(jsonResponse({ items: [], next_cursor: null })); } if (url.includes("/memory-proposals?")) return Promise.resolve(jsonResponse([])); return Promise.resolve(jsonResponse({}, false)); });
    vi.stubGlobal("fetch", fetchMock); renderAt(); await userEvent.selectOptions(await screen.findByLabelText("Project or Unassigned"), projectId); expect(await screen.findByText("No pending captures in this context.")).toBeInTheDocument();
    resolveOld(jsonResponse({ items: [{ id: "99999999-9999-4999-8999-999999999999", project_id: null, content: "stale unassigned content", state: "pending", revision: 1, created_at: "2026-12-06T10:00:00Z", updated_at: "2026-12-06T10:00:00Z", processed_at: null, resulting_source_id: null }], next_cursor: null })); await Promise.resolve(); expect(screen.queryByText("stale unassigned content")).not.toBeInTheDocument();
  });
});
