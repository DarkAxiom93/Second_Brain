import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App } from "./App";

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

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("application shell", () => {
  it("renders the shell and every navigation link", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
    renderAt();
    expect(screen.getByText("Second Brain")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    for (const name of [
      "Dashboard", "Projects", "Sources", "Proposals", "Memories",
      "Search", "Answers", "Agent", "Automations", "External Context", "Context Hub", "Settings",
    ]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
  });

  it("opens the functional Settings dashboard", () => {
    const fetchMock = vi.fn(() => new Promise(() => undefined));
    vi.stubGlobal("fetch", fetchMock); renderAt("/settings");
    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "System diagnostics" })).toBeInTheDocument();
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
    const link = screen.getByRole("link", { name: "Agent" });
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
    expect(await screen.findByRole("heading", { name: "Create a source" })).toBeInTheDocument();
    expect(screen.queryByText(/later user-interface checkpoint/i)).not.toBeInTheDocument();
  });

  it("renders Not Found for an unknown route without contacting the backend", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderAt("/not-a-real-page");
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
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
});

describe("dashboard", () => {
  it("shows loading and requests health and readiness", () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>(
      () => new Promise(() => undefined),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    expect(screen.getByText("Checking local services…")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/health",
      "/api/ready",
    ]);
  });

  it("renders successful responses safely and does not poll", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ status: "ok" }))
      .mockResolvedValueOnce(jsonResponse({ status: "ready" }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    expect(await screen.findByText("Local services are ready")).toBeInTheDocument();
    expect(screen.getByText("Healthy")).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    await new Promise((resolve) => window.setTimeout(resolve, 30));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows a generic safe failure without sensitive response details", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ detail: "postgresql://admin:secret@internal-db/db" }, false),
      )
      .mockRejectedValueOnce(new Error("internal host 10.0.0.9"));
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
      .mockResolvedValueOnce(jsonResponse({ status: "ok" }))
      .mockResolvedValueOnce(jsonResponse({ status: "ready" }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    await userEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Local services are ready")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("rejects a malformed success response as a safe client error", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ status: "ok", internalHost: "private.example" }),
      )
      .mockResolvedValueOnce(jsonResponse({ status: "ready" }));
    vi.stubGlobal("fetch", fetchMock);
    renderAt();
    await waitFor(() =>
      expect(screen.getByText(/unable to confirm local services/i)).toBeInTheDocument(),
    );
    expect(document.body).not.toHaveTextContent("private.example");
  });
});
