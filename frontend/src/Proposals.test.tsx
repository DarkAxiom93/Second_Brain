import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProposalDetail, Proposals } from "./Proposals";
import { setLanguage } from "./i18n";

const id = "11111111-1111-4111-8111-111111111111"; const source = "22222222-2222-4222-8222-222222222222"; const doc = "33333333-3333-4333-8333-333333333333"; const run = "44444444-4444-4444-8444-444444444444";
const item = { id, run_id: run, source_id: source, document_id: doc, source_chunk_id: null, project_id: null, proposal_index: 0, title: "Durable fact", summary: null, content: "public proposal content", memory_type: "semantic", importance: .5, confidence: .8, source_locator: null, review_status: "pending", review_note: null, reviewed_at: null, memory_id: null, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", source_type: "note", source_name: "Notes", original_filename: null, run_provider: "fake", run_model: "fake", run_prompt_version: "v1" };
const detail = { ...item, source_chunk_hash: "a".repeat(64), evidence_text: "private evidence snapshot", evidence_char_start: 0, evidence_char_end: 25, proposal_hash: "b".repeat(64), run_status: "completed", source_chunk_available: false };
const response = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: vi.fn().mockResolvedValue(body) } as unknown as Response);
afterEach(async () => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); await setLanguage("en"); localStorage.clear(); });
describe("proposal workflow", () => {
  it("localizes the Hebrew queue and preserves hostile proposal values and exact filters", async () => {
    await setLanguage("he");
    const hostileTitle = '<img src=x onerror="alert(1)"> הצעה English\u202E.exe';
    const hostileContent = "תוכן English / C:\\Users\\אבג";
    const hostileSource = "מקור English 123\u202E.txt";
    const fetchMock = vi.fn((url: string) => Promise.resolve(response(url.includes("/projects?") ? [] : [{ ...item, title: hostileTitle, content: hostileContent, source_name: hostileSource }])));
    vi.stubGlobal("fetch", fetchMock); render(<MemoryRouter><Proposals /></MemoryRouter>);

    expect(await screen.findByRole("heading", { name: "הצעות" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(screen.getByText(hostileTitle)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileContent)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileSource)).toHaveAttribute("dir", "auto");
    expect(document.querySelector("img")).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("מצב הסקירה"), "approved");
    expect(await screen.findByText("אושר")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/memory-proposals?review_status=approved&limit=20&offset=0")).toBe(true);
    expect(screen.getByRole("navigation", { name: "דפי הצעות" })).toBeInTheDocument();
  });

  it("renders real list data without evidence or N+1 requests and filters", async () => { const fetch = vi.fn((url: string) => Promise.resolve(response(url.includes("/projects?") ? [] : [item]))); vi.stubGlobal("fetch", fetch); render(<MemoryRouter><Proposals /></MemoryRouter>); expect(await screen.findByText("public proposal content")).toBeInTheDocument(); expect(screen.queryByText("private evidence snapshot")).not.toBeInTheDocument(); expect(fetch).toHaveBeenCalledTimes(2); await userEvent.selectOptions(screen.getByLabelText("Review status"), "approved"); expect(fetch).toHaveBeenCalledTimes(3); });
  it("handles empty, failure and Retry", async () => { let proposalCalls = 0; const fetch = vi.fn((url: string) => url.includes("/projects?") ? Promise.resolve(response([])) : ++proposalCalls === 1 ? Promise.resolve(response({}, 503)) : Promise.resolve(response([]))); vi.stubGlobal("fetch", fetch); render(<MemoryRouter><Proposals /></MemoryRouter>); await userEvent.click(await screen.findByRole("button", { name: "Retry" })); expect(await screen.findByText(/No proposals/)).toBeInTheDocument(); });
  it("renders evidence only on detail and requires confirmation before approve", async () => { const fetch = vi.fn().mockResolvedValue(response(detail)); vi.stubGlobal("fetch", fetch); vi.spyOn(window, "confirm").mockReturnValue(false); render(<MemoryRouter initialEntries={[`/proposals/${id}`]}><Routes><Route path="/proposals/:proposalId" element={<ProposalDetail/>}/></Routes></MemoryRouter>); expect(await screen.findByText("private evidence snapshot")).toBeInTheDocument(); await userEvent.click(screen.getByRole("button", { name: "Approve" })); expect(window.confirm).toHaveBeenCalled(); expect(fetch).toHaveBeenCalledTimes(1); });
  it("handles malformed and missing IDs without exposing payloads", async () => { const fetch = vi.fn(); vi.stubGlobal("fetch", fetch); render(<MemoryRouter initialEntries={["/proposals/bad"]}><Routes><Route path="/proposals/:proposalId" element={<ProposalDetail/>}/></Routes></MemoryRouter>); expect(screen.getByRole("heading", { name: /Invalid proposal/ })).toBeInTheDocument(); expect(fetch).not.toHaveBeenCalled(); });
  it("localizes Hebrew review, isolates hostile evidence, and preserves the exact rejection payload", async () => {
    await setLanguage("he");
    const hostileTitle = "הצעה English 123";
    const hostileContent = '<script>alert("x")</script> תוכן English\u202E.txt';
    const hostileEvidence = '<svg onload="alert(1)"> ראיה English';
    const hostileLocator = "שורה 2 / C:\\Users\\אבג";
    const hostileNote = "נדחה because English\u202E.exe";
    const hostileDetail = { ...detail, title: hostileTitle, content: hostileContent, evidence_text: hostileEvidence, source_locator: hostileLocator };
    const rejected = { ...hostileDetail, review_status: "rejected", review_note: hostileNote, reviewed_at: "2026-01-02T00:00:00Z" };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(hostileDetail))
      .mockResolvedValueOnce(response({ ...rejected, transition_status: "updated" }))
      .mockResolvedValueOnce(response(rejected));
    vi.stubGlobal("fetch", fetchMock); vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<MemoryRouter initialEntries={[`/proposals/${id}`]}><Routes><Route path="/proposals/:proposalId" element={<ProposalDetail/>}/></Routes></MemoryRouter>);

    expect(await screen.findByRole("heading", { name: hostileTitle })).toBeInTheDocument();
    expect(screen.getByText(hostileContent)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileEvidence)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileLocator)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(new RegExp(run))).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("a".repeat(64))).toHaveAttribute("dir", "ltr");
    expect(document.querySelector("script, svg")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "דחייה" }));
    expect(screen.getByLabelText(/הערת סקירה/)).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("יש להזין הערת דחייה");
    await userEvent.type(screen.getByLabelText(/הערת סקירה/), hostileNote);
    await userEvent.click(screen.getByRole("button", { name: "דחייה" }));
    expect(await screen.findByText(/הסקירה הושלמה/)).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][0]).toBe(`/api/memory-proposals/${id}/reject`);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ review_note: hostileNote });
    expect(window.confirm).toHaveBeenCalledWith("לדחות את ההצעה?");
  });
});
