import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SourceDetail, Sources } from "./Sources";
import { setLanguage } from "./i18n";

const id = "11111111-1111-4111-8111-111111111111";
const source = { id, source_type: "note", name: "Research notes", reference: "page 2", checksum: "abc", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-02T00:00:00Z" };
const memory = { link_id: "22222222-2222-4222-8222-222222222222", source_id: id, memory_id: "33333333-3333-4333-8333-333333333333", source_location: "paragraph 1", linked_at: "2026-01-03T00:00:00Z", project_id: null, content: "safe", legacy_source: null, title: "Linked fact", summary: null, memory_type: "fact", importance: 0.5, confidence: 0.5, status: "active", event_time: null, expires_at: null, supersedes_id: null, memory_created_at: "2026-01-03T00:00:00Z", memory_updated_at: "2026-01-03T00:00:00Z" };
function response(body: unknown, status = 200): Response { return { ok: status >= 200 && status < 300, status, json: vi.fn().mockResolvedValue(body) } as unknown as Response; }
function renderList() { return render(<MemoryRouter><Routes><Route path="/" element={<Sources />} /><Route path="/sources/:sourceId" element={<p>Created source page</p>} /></Routes></MemoryRouter>); }
function renderDetail(value = id) { return render(<MemoryRouter initialEntries={[`/sources/${value}`]}><Routes><Route path="/sources/:sourceId" element={<SourceDetail />} /></Routes></MemoryRouter>); }
afterEach(async () => { cleanup(); vi.unstubAllGlobals(); await setLanguage("en"); localStorage.clear(); });

describe("sources list and creation", () => {
  it("localizes the Hebrew list and create validation while preserving hostile Source values", async () => {
    await setLanguage("he");
    const hostileName = '<img src=x onerror="alert(1)"> מקור English 123\u202E.exe';
    const technicalType = "github/issue.v1";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response([{ ...source, name: hostileName, source_type: technicalType }])));
    renderList();

    expect(await screen.findByRole("heading", { name: "מקורות" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    const sourceName = screen.getByText(hostileName);
    expect(sourceName).toHaveAttribute("dir", "auto");
    expect(sourceName.textContent).toBe(hostileName);
    expect(screen.getByText(technicalType)).toHaveAttribute("dir", "ltr");
    expect(screen.getByRole("navigation", { name: "דפי מקורות" })).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "מקור חדש" }));
    const type = screen.getByLabelText("סוג המקור");
    expect(type).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "יצירת מקור" }));
    expect(await screen.findByText("יש להזין סוג מקור.")).toHaveAttribute("role", "alert");
    expect(type).toHaveFocus();
  });

  it("shows loading, one list request, safe fields, and accessible pagination", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response([source])); vi.stubGlobal("fetch", fetchMock); renderList();
    expect(screen.getByText("Loading sources…")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: source.name })).toHaveAttribute("href", `/sources/${id}`);
    expect(fetchMock).toHaveBeenCalledTimes(1); expect(fetchMock.mock.calls[0][0]).toBe("/api/sources?limit=20&offset=0");
    expect(screen.getByRole("navigation", { name: "Source pages" })).toBeInTheDocument();
  });

  it("handles empty, failure, and manual Retry without polling", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(response({}, 503)).mockResolvedValueOnce(response([])); vi.stubGlobal("fetch", fetchMock); renderList();
    await userEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No sources found.")).toBeInTheDocument();
    await new Promise((resolve) => window.setTimeout(resolve, 30)); expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("uses correct next-page parameters", async () => {
    const page = Array.from({ length: 20 }, (_, index) => ({ ...source, id: `${index.toString(16).padStart(8, "0")}-1111-4111-8111-111111111111`, name: `Source ${index}` }));
    const fetchMock = vi.fn().mockResolvedValueOnce(response(page)).mockResolvedValueOnce(response([])); vi.stubGlobal("fetch", fetchMock); renderList();
    await userEvent.click(await screen.findByRole("button", { name: "Next" }));
    await waitFor(() => expect(fetchMock.mock.calls[1][0]).toBe("/api/sources?limit=20&offset=20"));
  });

  it("focuses the first invalid field and sends the exact trimmed creation body", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(response([])).mockResolvedValueOnce(response(source)); vi.stubGlobal("fetch", fetchMock); renderList();
    await userEvent.click(screen.getByRole("button", { name: "New source" }));
    await userEvent.click(screen.getByRole("button", { name: "Create source" })); expect(screen.getByLabelText("Source type")).toHaveFocus();
    await userEvent.type(screen.getByLabelText("Source type"), " note "); await userEvent.type(screen.getByLabelText("Name"), " Research notes "); await userEvent.type(screen.getByLabelText(/Reference/), " page 2 ");
    await userEvent.click(screen.getByRole("button", { name: "Create source" }));
    expect(await screen.findByText("Created source page")).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ source_type: "note", name: "Research notes", reference: "page 2", checksum: null });
  });

  it("prevents duplicate submission and keeps values after failure", async () => {
    let resolveCreate!: (value: Response) => void;
    const fetchMock = vi.fn().mockResolvedValueOnce(response([])).mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveCreate = resolve; })); vi.stubGlobal("fetch", fetchMock); renderList();
    await userEvent.click(screen.getByRole("button", { name: "New source" }));
    await userEvent.type(screen.getByLabelText("Source type"), "note"); await userEvent.type(screen.getByLabelText("Name"), "Keep me");
    const submit = screen.getByRole("button", { name: "Create source" }); await userEvent.click(submit); expect(submit).toBeDisabled(); expect(fetchMock).toHaveBeenCalledTimes(2);
    resolveCreate(response({}, 503)); expect(await screen.findByRole("alert")).toHaveTextContent("could not be created"); expect(screen.getByLabelText("Name")).toHaveValue("Keep me");
  });

  it("cancels list and creation requests on unmount", async () => {
    let signal: AbortSignal | undefined; vi.stubGlobal("fetch", vi.fn((_url, init) => { signal = init?.signal; return new Promise(() => undefined); }));
    const view = renderList(); expect(signal?.aborted).toBe(false); view.unmount(); expect(signal?.aborted).toBe(true);
  });
});

describe("source detail", () => {
  it("localizes Hebrew detail and isolates hostile provenance without changing exact requests", async () => {
    await setLanguage("he");
    const hostileName = "מקור English / 11111111-1111-4111-8111-111111111111";
    const hostileFilename = '<svg onload="alert(1)"> מסמך English\u202E.pdf';
    const hostileMemory = "זיכרון English 987\u202E.exe";
    const hostileLocation = "פסקה 1 / C:\\Users\\אבג";
    const reference = "https://example.test/אבג?q=English";
    const checksum = "a".repeat(64);
    const documentId = "44444444-4444-4444-8444-444444444444";
    const documentRecord = { id: documentId, source_id: id, media_type: "text/plain", original_filename: hostileFilename, byte_size: 12, ingestion_status: "extracted", error_code: null, extracted_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", chunk_count: 1 };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ ...source, name: hostileName, reference, checksum }))
      .mockResolvedValueOnce(response([{ ...memory, title: hostileMemory, source_location: hostileLocation }]))
      .mockResolvedValueOnce(response([documentRecord]));
    vi.stubGlobal("fetch", fetchMock);
    renderDetail();

    const heading = await screen.findByRole("heading", { name: hostileName });
    expect(heading.querySelector("bdi")).toHaveAttribute("dir", "auto");
    for (const node of screen.getAllByText(hostileName)) expect(node).toHaveAttribute("dir", "auto");
    expect(screen.getByText(reference)).toHaveAttribute("dir", "ltr");
    expect(screen.getByText(checksum)).toHaveAttribute("dir", "ltr");
    expect(screen.getByText(hostileFilename)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileMemory)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileLocation)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(id)).toHaveAttribute("dir", "ltr");
    expect(document.querySelector("svg")).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `/api/sources/${id}`,
      `/api/sources/${id}/memories?limit=100&offset=0`,
      `/api/sources/${id}/documents?limit=20&offset=0`,
    ]);
    expect(screen.getByRole("link", { name: "קליטת מסמך" })).toHaveAttribute("href", `/sources/${id}/ingest`);
    expect(screen.getByRole("link", { name: "חזרה למקורות" })).toHaveAttribute("href", "/sources");
  });

  it("shows all fields and existing relationship summary", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(response(source)).mockResolvedValueOnce(response([memory])).mockResolvedValueOnce(response([])); vi.stubGlobal("fetch", fetchMock); renderDetail();
    expect(screen.getByText("Loading source…")).toBeInTheDocument(); expect(await screen.findByRole("heading", { name: source.name })).toBeInTheDocument();
    for (const value of [id, source.source_type, source.reference, source.checksum, memory.title]) expect(screen.getByText(value)).toBeInTheDocument();
    expect(screen.getByText(/paragraph 1/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3); expect(screen.getByRole("link", { name: "Ingest document" })).toHaveAttribute("href", `/sources/${id}/ingest`); expect(screen.getByText("No documents ingested.")).toBeInTheDocument();
  });

  it("sends no request for a malformed UUID", () => { const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); renderDetail("bad"); expect(screen.getByRole("heading", { name: "Invalid source address" })).toBeInTheDocument(); expect(fetchMock).not.toHaveBeenCalled(); });

  it("distinguishes missing and rejects malformed payloads safely", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(response({ detail: "source not found" }, 404)).mockResolvedValueOnce(response([])).mockResolvedValueOnce(response([])); vi.stubGlobal("fetch", fetchMock); renderDetail(); expect(await screen.findByRole("heading", { name: "Source not found" })).toBeInTheDocument();
    cleanup(); fetchMock.mockReset().mockResolvedValueOnce(response({ ...source, internal: "secret" })).mockResolvedValueOnce(response([])).mockResolvedValueOnce(response([])); renderDetail(); expect(await screen.findByRole("heading", { name: "Source unavailable" })).toBeInTheDocument(); expect(document.body).not.toHaveTextContent("secret");
  });

  it("cancels all detail requests on unmount", () => { const signals: AbortSignal[] = []; vi.stubGlobal("fetch", vi.fn((_url, init) => { signals.push(init.signal); return new Promise(() => undefined); })); const view = renderDetail(); view.unmount(); expect(signals).toHaveLength(3); expect(signals.every((signal) => signal.aborted)).toBe(true); });
});
