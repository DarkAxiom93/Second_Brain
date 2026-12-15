import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExtractionPanel } from "./ExtractionPanel";
import { setLanguage } from "./i18n";

const sourceId = "11111111-1111-4111-8111-111111111111";
const documentId = "22222222-2222-4222-8222-222222222222";
const operationId = "44444444-4444-4444-8444-444444444444";
const runId = "55555555-5555-4555-8555-555555555555";
const sourceDocument = { id: documentId, source_id: sourceId, media_type: "text/plain", original_filename: "notes.txt", byte_size: 12, ingestion_status: "extracted", error_code: null, extracted_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", chunk_count: 1 };
const config = { provider: "openai", model: "test-model", prompt_version: "v1", locally_configured: true, provider_verified: false, timeout_seconds: 6, timeout_min_exclusive: 0, timeout_max_inclusive: 300 };
const generation = { operation_id: operationId, id: runId, document_id: documentId, project_id: null, provider: "openai", model: "test-model", prompt_version: "v1", input_hash: "a".repeat(64), attempt: 1, run_status: "completed", error_code: null, started_at: "2026-01-01T00:00:00Z", completed_at: "2026-01-01T00:00:01Z", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:01Z", proposal_count: 2, generation_status: "created" };
const reconciliation = { operation_id: operationId, run_id: runId, document_id: documentId, project_id: null, provider: "openai", model: "test-model", prompt_version: "v1", input_hash: "a".repeat(64), attempt: 1, run_status: "pending", error_code: null, started_at: "2026-01-01T00:00:00Z", completed_at: null };
function response(body: unknown, status = 200, code?: string): Response { return { ok: status >= 200 && status < 300, status, headers: new Headers(code ? { "X-Second-Brain-Error-Code": code } : {}), json: vi.fn().mockResolvedValue(body) } as unknown as Response; }
function view(search = "") { return render(<MemoryRouter initialEntries={[`/source-documents/${documentId}${search}`]}><Routes><Route path="/source-documents/:documentId" element={<ExtractionPanel document={sourceDocument} />} /><Route path="/proposals" element={<p>Proposal review destination</p>} /></Routes></MemoryRouter>); }
function scopedView(scope: { kind: "unassigned" } | { kind: "project"; projectId: string }) { return render(<MemoryRouter><Routes><Route path="*" element={<ExtractionPanel sourceId={sourceId} scope={scope} />} /><Route path="/proposals" element={<p>Proposal review destination</p>} /></Routes></MemoryRouter>); }

beforeEach(() => { sessionStorage.clear(); vi.stubGlobal("confirm", vi.fn(() => true)); vi.stubGlobal("crypto", { randomUUID: vi.fn(() => operationId) }); });
afterEach(async () => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); sessionStorage.clear(); await setLanguage("en"); localStorage.clear(); });

describe("CP126-B extraction reliability", () => {
  it("localizes Hebrew controls and announcements while isolating provider identities", async () => {
    await setLanguage("he");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(config)));
    view();

    expect(await screen.findByRole("heading", { name: "יצירת הצעות" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("המסמך מוכן לחילוץ");
    expect(screen.getByText("openai")).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("test-model")).toHaveAttribute("dir", "ltr");
    expect(screen.getByRole("button", { name: "יצירת הצעות" })).toBeEnabled();
    expect(screen.getByText("מוכן")).toBeInTheDocument();
  });

  it("V18-01 waits beyond five seconds, creates caller identity first, and refreshes the exact proposal run", async () => {
    vi.useFakeTimers(); let finish!: (value: Response) => void;
    const fetchMock = vi.fn((url: string) => url.endsWith("/extraction-configuration") ? Promise.resolve(response(config)) : new Promise<Response>(resolve => { finish = resolve; }));
    vi.stubGlobal("fetch", fetchMock); view(); await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByRole("button", { name: "Generate proposals" }));
    const request = fetchMock.mock.calls[1] as unknown as [string, RequestInit]; const body = JSON.parse(request[1].body as string);
    expect(body).toMatchObject({ operation_id: operationId, chunk_start: 0, chunk_limit: 10, max_proposals_per_chunk: 3 }); expect(body).not.toHaveProperty("project_id");
    expect(sessionStorage.getItem(`second-brain:extraction:v1:${sourceId}:legacy`)).toContain(operationId);
    await act(async () => { await vi.advanceTimersByTimeAsync(6_000); }); expect(screen.getByText(/Waiting 6s/)).toBeInTheDocument();
    await act(async () => { finish(response(generation)); await Promise.resolve(); }); expect(screen.getByText("Proposal review destination")).toBeInTheDocument(); expect(sessionStorage.length).toBe(0);
  });

  it("V18-02 shows configured-but-unverified separately from missing configuration", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(config))); view();
    expect(await screen.findByText(/configured locally; live readiness is not verified/i)).toBeInTheDocument(); expect(screen.getByRole("button", { name: "Generate proposals" })).toBeEnabled(); cleanup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ ...config, locally_configured: false }))); view();
    expect(await screen.findByText(/Configure an extraction provider/)).toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Generate proposals" })).not.toBeInTheDocument();
  });

  it("V18-04 distinguishes intentional local stop and checks status without duplicate provider work", async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith("/extraction-configuration")) return Promise.resolve(response(config));
      if (url.includes("/reconcile")) return Promise.resolve(response(reconciliation));
      return new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("stopped", "AbortError")), { once: true }));
    }); vi.stubGlobal("fetch", fetchMock); view(); await userEvent.click(await screen.findByRole("button", { name: "Generate proposals" }));
    await userEvent.click(screen.getByRole("button", { name: "Stop waiting" })); expect(await screen.findByText(/Local waiting stopped/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Check status" })); expect(await screen.findByText(/still pending/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/memory-proposals"))).toHaveLength(1); expect(screen.queryByRole("button", { name: "Generate proposals" })).not.toBeInTheDocument();
  });

  it("recovers bounded exact metadata after reload and accepts authoritative completion", async () => {
    sessionStorage.setItem(`second-brain:extraction:v1:${sourceId}:unassigned`, JSON.stringify({ version: 1, sourceId, documentId, operationId, scope: { kind: "unassigned" }, provider: "openai", model: "test-model", promptVersion: "v1", expiresAt: Date.now() + 60_000 }));
    const fetchMock = vi.fn((url: string, init?: RequestInit) => { void init; return url.endsWith("/extraction-configuration") ? Promise.resolve(response(config)) : Promise.resolve(response({ ...reconciliation, run_status: "completed", completed_at: "2026-01-01T00:00:01Z" })); });
    vi.stubGlobal("fetch", fetchMock); view("?scope=unassigned"); expect(await screen.findByText(/unresolved extraction was recovered/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Check status" })); expect(await screen.findByText("Proposal review destination")).toBeInTheDocument();
    const body = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string); expect(body).toEqual({ project_id: null });
  });

  it("preserves exact Project scope and prevents repeated submission clicks", async () => {
    const observed: { signal: AbortSignal | null } = { signal: null };
    const fetchMock = vi.fn((url: string, init?: RequestInit) => { if (url.endsWith("/extraction-configuration")) return Promise.resolve(response(config)); observed.signal = init?.signal ?? null; return new Promise<Response>(() => undefined); });
    vi.stubGlobal("fetch", fetchMock); const projectId = "77777777-7777-4777-8777-777777777777"; const rendered = view(`?scope=project&project_id=${projectId}`);
    const button = await screen.findByRole("button", { name: "Generate proposals" }); await userEvent.click(button); fireEvent.click(button);
    const generationCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/memory-proposals")); expect(generationCalls).toHaveLength(1);
    expect(JSON.parse((generationCalls[0][1] as RequestInit).body as string).project_id).toBe(projectId); rendered.unmount(); expect(observed.signal?.aborted).toBe(true);
  });

  it("reaches explicit scoped Source extraction without relying on the legacy document route", async () => {
    const projectId = "77777777-7777-4777-8777-777777777777";
    const fetchMock = vi.fn((url: string, init?: RequestInit) => { void init; return url.endsWith("/extraction-configuration") ? Promise.resolve(response(config)) : Promise.resolve(response({ ...generation, project_id: projectId })); });
    vi.stubGlobal("fetch", fetchMock); scopedView({ kind: "project", projectId }); await userEvent.click(await screen.findByRole("button", { name: "Generate proposals" }));
    expect(await screen.findByText("Proposal review destination")).toBeInTheDocument(); const body = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string); expect(body.project_id).toBe(projectId);
  });

  it("fails closed for invalid scope and unavailable recovery storage before provider submission", async () => {
    const invalidFetch = vi.fn(); vi.stubGlobal("fetch", invalidFetch); view("?scope=project&project_id=bad"); expect(await screen.findByText(/scope is invalid/i)).toBeInTheDocument(); expect(invalidFetch).not.toHaveBeenCalled(); cleanup();
    const fetchMock = vi.fn().mockResolvedValue(response(config)); vi.stubGlobal("fetch", fetchMock); const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("denied", "SecurityError"); }); view();
    await userEvent.click(await screen.findByRole("button", { name: "Generate proposals" })); expect(await screen.findByText(/recovery storage is unavailable/i)).toBeInTheDocument(); expect(fetchMock).toHaveBeenCalledTimes(1); storage.mockRestore();
  });

  it("bounds ambiguity polling, carries the discovered identity, and never retries generation", async () => {
    vi.useFakeTimers(); let reconciliationCount = 0;
    const fetchMock = vi.fn((url: string) => {
      if (url.endsWith("/extraction-configuration")) return Promise.resolve(response(config));
      if (url.endsWith("/memory-proposals")) return Promise.reject(new TypeError("network secret"));
      reconciliationCount += 1; return Promise.resolve(response(reconciliation));
    }); vi.stubGlobal("fetch", fetchMock); view(); await act(async () => { await Promise.resolve(); }); fireEvent.click(screen.getByRole("button", { name: "Generate proposals" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(6_000); });
    expect(reconciliationCount).toBe(5); expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/memory-proposals"))).toHaveLength(1);
    const secondReconciliation = fetchMock.mock.calls.filter(([url]) => String(url).includes("/reconcile"))[1] as unknown as [string, RequestInit];
    expect(JSON.parse(secondReconciliation[1].body as string)).toMatchObject({ run_id: runId, document_id: documentId, input_hash: "a".repeat(64) });
  });

  it("requires authoritative failed reconciliation before exposing explicit retry", async () => {
    sessionStorage.setItem(`second-brain:extraction:v1:${sourceId}:legacy`, JSON.stringify({ version: 1, sourceId, documentId, operationId, scope: { kind: "legacy" }, provider: "openai", model: "test-model", promptVersion: "v1", expiresAt: Date.now() + 60_000 }));
    const fetchMock = vi.fn((url: string) => url.endsWith("/extraction-configuration") ? Promise.resolve(response(config)) : Promise.resolve(response({ ...reconciliation, run_status: "failed", error_code: "provider_request_failed", completed_at: "2026-01-01T00:00:01Z" })));
    vi.stubGlobal("fetch", fetchMock); view(); await userEvent.click(await screen.findByRole("button", { name: "Check status" }));
    expect(await screen.findByRole("button", { name: "Try again" })).toBeEnabled(); expect(sessionStorage.length).toBe(0); expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/memory-proposals"))).toHaveLength(0);
  });

  it("uses one exact reconciliation read for a known server failure instead of ambiguity polling", async () => {
    let reconciliations = 0; const fetchMock = vi.fn((url: string) => { if (url.endsWith("/extraction-configuration")) return Promise.resolve(response(config)); if (url.endsWith("/memory-proposals")) return Promise.resolve(response({ detail: "hostile secret" }, 502, "provider_request_failed")); reconciliations += 1; return Promise.resolve(response({ ...reconciliation, run_status: "failed", error_code: "provider_request_failed", completed_at: "2026-01-01T00:00:01Z" })); });
    vi.stubGlobal("fetch", fetchMock); view(); await userEvent.click(await screen.findByRole("button", { name: "Generate proposals" })); expect(await screen.findByRole("button", { name: "Try again" })).toBeEnabled(); expect(reconciliations).toBe(1); expect(document.body).not.toHaveTextContent("hostile secret");
  });

  it("rejects substituted recovery and hostile malformed responses without displaying their content", async () => {
    sessionStorage.setItem(`second-brain:extraction:v1:${sourceId}:legacy`, JSON.stringify({ version: 1, sourceId: "99999999-9999-4999-8999-999999999999", documentId, operationId, scope: { kind: "legacy" }, provider: "openai", model: "test-model", promptVersion: "v1", expiresAt: Date.now() + 60_000 }));
    const hostile = "secret-key document payload <script>alert(1)</script>"; const fetchMock = vi.fn().mockResolvedValueOnce(response(config)).mockResolvedValueOnce(response({ detail: hostile, raw_exception: hostile }));
    vi.stubGlobal("fetch", fetchMock); view(); const button = await screen.findByRole("button", { name: "Generate proposals" }); expect(sessionStorage.length).toBe(0); await userEvent.click(button);
    expect(await screen.findByText(/outcome could not be confirmed safely/i)).toBeInTheDocument(); expect(document.body).not.toHaveTextContent(hostile); expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/memory-proposals"))).toHaveLength(1);
  });
});
