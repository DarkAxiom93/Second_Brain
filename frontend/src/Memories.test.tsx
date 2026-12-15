import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Memories, MemoryDetail } from "./Memories";
import { setLanguage } from "./i18n";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const memory = { id: ID, project_id: null, content: "Private evidence body", source: null, title: "A fact", summary: "Safe summary", memory_type: "semantic", importance: .7, confidence: .8, status: "active", event_time: null, expires_at: null, supersedes_id: null, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" };
const response = (body: unknown, status = 200): Response => ({ ok: status >= 200 && status < 300, status, json: vi.fn().mockResolvedValue(body) } as unknown as Response);
function list() { return render(<MemoryRouter><Memories /></MemoryRouter>); }
function detail(path = `/memories/${ID}`) { return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/memories/:memoryId" element={<MemoryDetail />}/><Route path="/memories" element={<Memories />}/></Routes></MemoryRouter>); }
afterEach(async () => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); await setLanguage("en"); localStorage.clear(); });

describe("Memories browser", () => {
  it("localizes Hebrew filters and preserves hostile Memory text and exact API filter values", async () => {
    await setLanguage("he");
    const hostileTitle = '<img src=x onerror="alert(1)"> זיכרון English\u202E.exe';
    const hostileSummary = "תקציר English / C:\\Users\\אבג";
    const fetchMock = vi.fn((url: string) => Promise.resolve(response(url.includes("/projects?") ? [] : [{ ...memory, title: hostileTitle, summary: hostileSummary }])));
    vi.stubGlobal("fetch", fetchMock); list();

    expect(await screen.findByRole("heading", { name: "זיכרונות" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(screen.getByText(hostileTitle)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileSummary)).toHaveAttribute("dir", "auto");
    expect(document.querySelector("img")).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("מצב"), "expired");
    await userEvent.click(screen.getByRole("button", { name: "החלת מסננים" }));
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith("/api/memories?status=expired&limit=20&offset=0", expect.anything()));
    expect(screen.getByRole("navigation", { name: "דפי זיכרונות" })).toBeInTheDocument();
  });

  it("renders a real page without N+1 detail requests and keeps evidence off cards", async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(response(url.includes("/projects?") ? [] : [memory]))); vi.stubGlobal("fetch", fetchMock); list();
    expect(await screen.findByRole("link", { name: "A fact" })).toHaveAttribute("href", `/memories/${ID}`);
    expect(screen.queryByText("Private evidence body")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("applies persisted filters and paginates", async () => {
    const memories = Array(20).fill(null).map((_, i) => ({ ...memory, id: `${String(i + 1).padStart(8, "0")}-1111-4111-8111-111111111111` })); const fetchMock = vi.fn((url: string) => Promise.resolve(response(url.includes("/projects?") ? [] : memories))); vi.stubGlobal("fetch", fetchMock); list(); await screen.findAllByRole("link", { name: "A fact" });
    await userEvent.selectOptions(screen.getByLabelText("Status"), "expired"); await userEvent.type(screen.getByLabelText(/Minimum confidence/), "0.6"); await userEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith("/api/memories?status=expired&confidence_min=0.6&limit=20&offset=0", expect.anything()));
    await userEvent.click(screen.getByRole("button", { name: "Next" })); await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining("offset=20"), expect.anything()));
  });
  it("shows failure and supports manual Retry", async () => { let memoryCalls = 0; const fetchMock = vi.fn((url: string) => url.includes("/projects?") ? Promise.resolve(response([])) : ++memoryCalls === 1 ? Promise.reject(new Error()) : Promise.resolve(response([]))); vi.stubGlobal("fetch", fetchMock); list(); await userEvent.click(await screen.findByRole("button", { name: "Retry" })); expect(await screen.findByText(/No Memories match/)).toBeInTheDocument(); expect(fetchMock).toHaveBeenCalledTimes(3); });
});

describe("Memory detail", () => {
  it("localizes Hebrew detail and isolates hostile content, provenance and advisories", async () => {
    await setLanguage("he");
    const hostileContent = '<script>alert("x")</script> ראיה English\u202E.txt';
    const hostileSource = '<svg onload="alert(1)"> מקור English';
    const hostileLocation = "שורות 1-2 / C:\\Users\\אבג";
    const hostileReason = "דומה because English 123\u202E.exe";
    const linked = { link_id: OTHER, memory_id: ID, source_id: OTHER, source_location: hostileLocation, linked_at: "2026-01-01T00:00:00Z", source_type: "github/issue.v1", name: hostileSource, reference: "https://example.test/אבג?q=English", checksum: "a".repeat(64), source_created_at: "2026-01-01T00:00:00Z", source_updated_at: "2026-01-01T00:00:00Z" };
    const fetchMock = vi.fn((url: string) => {
      if (url.endsWith("/sources?limit=100&offset=0")) return Promise.resolve(response([linked]));
      if (url.includes("similarities")) return Promise.resolve(response({ target_memory_id: ID, candidates: [{ memory_id: OTHER, classification: "similar", lexical_similarity: 0.5, semantic_similarity: null, reason: hostileReason }] }));
      if (url.includes("contradictions")) return Promise.resolve(response({ target_memory_id: ID, candidates: [] }));
      return Promise.resolve(response({ ...memory, title: "כותרת English", content: hostileContent }));
    });
    vi.stubGlobal("fetch", fetchMock); detail();

    expect(await screen.findByRole("heading", { name: "כותרת English" })).toBeInTheDocument();
    expect(screen.getByText(hostileContent)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileSource)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileLocation)).toHaveAttribute("dir", "auto");
    expect(await screen.findByText(hostileReason)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(ID)).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("github/issue.v1")).toHaveAttribute("dir", "ltr");
    expect(screen.getByText(linked.reference)).toHaveAttribute("dir", "ltr");
    expect(screen.getByRole("status")).toHaveTextContent("מצב: פעיל");
    expect(document.querySelector("script, svg")).toBeNull();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `/api/memories/${ID}`,
      `/api/memories/${ID}/sources?limit=100&offset=0`,
      `/api/memories/${ID}/similarities?limit=10`,
      `/api/memories/${ID}/contradictions?limit=10`,
    ]);
  });

  it("rejects malformed UUID locally", () => { const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock); detail("/memories/not-a-uuid"); expect(screen.getByRole("heading", { name: "Invalid Memory address" })).toBeInTheDocument(); expect(fetchMock).not.toHaveBeenCalled(); });
  it("renders detail provenance and advisories only after detail retrieval", async () => {
    const fetchMock = vi.fn((url: string) => { if (url.endsWith("/sources?limit=100&offset=0")) return Promise.resolve(response([{ link_id: OTHER, memory_id: ID, source_id: OTHER, source_location: "lines 1-2", linked_at: "2026-01-01T00:00:00Z", source_type: "note", name: "Notebook", reference: null, checksum: null, source_created_at: "2026-01-01T00:00:00Z", source_updated_at: "2026-01-01T00:00:00Z" }])); if (url.includes("similarities")) return Promise.resolve(response({ target_memory_id: ID, candidates: [] })); if (url.includes("contradictions")) return Promise.resolve(response({ target_memory_id: ID, candidates: [] })); return Promise.resolve(response(memory)); }); vi.stubGlobal("fetch", fetchMock); detail();
    expect(await screen.findByText("Private evidence body")).toBeInTheDocument(); expect(screen.getByRole("link", { name: "Notebook" })).toBeInTheDocument(); expect(await screen.findAllByText(/Read-only advisory/)).toHaveLength(2); expect(fetchMock).toHaveBeenCalledTimes(4);
  });
  it("submits exact quality values and refetches without optimistic mutation", async () => {
    // The mock retains the Fetch signature so its captured init can be asserted below.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    let reads = 0; const fetchMock = vi.fn((url: string, init: RequestInit) => { if (url.includes("/sources")) return Promise.resolve(response([])); if (url.includes("similarities") || url.includes("contradictions")) return Promise.resolve(response({ target_memory_id: ID, candidates: [] })); if (url.endsWith("/quality")) return Promise.resolve(response({ refinement_status: "updated", memory: { ...memory, confidence: .9, importance: .6 } })); reads++; return Promise.resolve(response(reads > 1 ? { ...memory, confidence: .9, importance: .6 } : memory)); }); vi.stubGlobal("fetch", fetchMock); detail(); await screen.findByText("Private evidence body"); await userEvent.clear(screen.getByLabelText("Confidence")); await userEvent.type(screen.getByLabelText("Confidence"), "0.9"); await userEvent.clear(screen.getByLabelText("Importance")); await userEvent.type(screen.getByLabelText("Importance"), "0.6"); await userEvent.click(screen.getByRole("button", { name: "Save quality" })); await screen.findByText(/Quality completed/); const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/quality")); expect(JSON.parse(String((call?.[1] as RequestInit).body))).toEqual({ confidence: .9, importance: .6 }); expect(reads).toBe(2);
  });
  it("validates supersession self-reference without submitting", async () => { const fetchMock = vi.fn((url: string) => url.includes("/sources") ? Promise.resolve(response([])) : url.includes("similarities") || url.includes("contradictions") ? Promise.resolve(response({ target_memory_id: ID, candidates: [] })) : Promise.resolve(response(memory))); vi.stubGlobal("fetch", fetchMock); detail(); await screen.findByText("Private evidence body"); await userEvent.type(screen.getByLabelText("Replacement Memory UUID"), ID); await userEvent.click(screen.getByRole("button", { name: "Supersede Memory" })); expect(await screen.findByText(/cannot supersede itself/)).toBeInTheDocument(); expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/supersede"))).toBe(false); });
});
