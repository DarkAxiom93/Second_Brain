import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Search } from "./Search";
import { setLanguage } from "./i18n";

const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const PROJECT = "33333333-3333-4333-8333-333333333333";
const memory = (id: string, title: string) => ({
  id,
  project_id: PROJECT,
  content: `${title} full content`,
  source: null,
  title,
  summary: `${title} summary`,
  memory_type: "semantic",
  importance: 0.7,
  confidence: 0.8,
  status: "active",
  event_time: null,
  expires_at: null,
  supersedes_id: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});
const explained = (
  id: string,
  title: string,
  rank = 1,
  explanation: Record<string, unknown> = {},
) => ({
  rank,
  memory: memory(id, title),
  explanation: {
    mode: "lexical",
    matched_by: ["lexical"],
    lexical_rank: rank,
    semantic_rank: null,
    lexical_signal: 0.25,
    semantic_signal: null,
    lexical_rrf_contribution: null,
    semantic_rrf_contribution: null,
    fused_rrf_score: null,
    ...explanation,
  },
});
const response = (body: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  }) as unknown as Response;
function page() {
  return render(
    <MemoryRouter>
      <Search />
    </MemoryRouter>,
  );
}
async function fill(query = "needle") {
  await userEvent.type(screen.getByLabelText("Query"), query);
}
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await setLanguage("en");
  localStorage.clear();
});

describe("Search", () => {
  it("localizes Hebrew search and preserves hostile results and the exact request contract", async () => {
    await setLanguage("he");
    const hostileTitle = '<img src=x onerror="alert(1)"> זיכרון English\u202E.exe';
    const hostileSummary = "תקציר English / C:\\Users\\אבג";
    const query = "חיפוש English 123";
    const result = explained(ID1, hostileTitle, 4, { mode: "hybrid", matched_by: ["lexical", "semantic"], lexical_rank: 2, semantic_rank: 3, lexical_signal: .4, semantic_signal: .6, lexical_rrf_contribution: .016, semantic_rrf_contribution: .015, fused_rrf_score: .031 });
    const fetchMock = vi.fn().mockResolvedValue(response([{ ...result, memory: { ...result.memory, summary: hostileSummary } }]));
    vi.stubGlobal("fetch", fetchMock); page();
    expect(screen.getByRole("heading", { name: "חיפוש" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    fireEvent.change(screen.getByLabelText("שאילתה"), { target: { value: query } });
    await userEvent.selectOptions(screen.getByLabelText("מצב חיפוש"), "hybrid");
    await userEvent.click(screen.getByRole("button", { name: "חיפוש" }));
    expect(await screen.findByText(hostileTitle)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(hostileSummary)).toHaveAttribute("dir", "auto");
    expect(screen.getByText(PROJECT)).toHaveAttribute("dir", "ltr");
    expect(screen.getByRole("heading", { name: "מדוע נמצאה התאמה" })).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ query, mode: "hybrid", filters: {}, pagination: { limit: 20, offset: 0 } });
  });

  it("does not request before explicit submission and validates the first invalid field", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    page();
    await fill("draft");
    await userEvent.clear(screen.getByLabelText("Query"));
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a search query",
    );
    expect(screen.getByLabelText("Query")).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("uses the exact explained contract and preserves backend ranks, links, and order", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        response([explained(ID2, "Second", 8), explained(ID1, "First", 12)]),
      );
    vi.stubGlobal("fetch", fetchMock);
    page();
    fireEvent.change(screen.getByLabelText("Query"), {
      target: { value: "needle" },
    });
    fireEvent.change(screen.getByLabelText(/Project UUID/), {
      target: { value: PROJECT },
    });
    await userEvent.selectOptions(
      screen.getByLabelText(/Memory type/),
      "semantic",
    );
    await userEvent.selectOptions(screen.getByLabelText(/Status/), "active");
    fireEvent.change(screen.getByLabelText(/Minimum confidence/), {
      target: { value: "0.5" },
    });
    fireEvent.change(screen.getByLabelText(/Maximum importance/), {
      target: { value: "0.9" },
    });
    fireEvent.change(screen.getByLabelText("Limit"), {
      target: { value: "10" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    const links = await screen.findAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Second", "First"]);
    expect(links[0]).toHaveAttribute("href", `/memories/${ID2}`);
    expect(screen.getAllByText("8")[0]).toHaveAttribute("dir", "ltr");
    expect(screen.getAllByText("12")[0]).toHaveAttribute("dir", "ltr");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/memories/search/explained");
    expect(JSON.parse(String(init.body))).toEqual({
      query: "needle",
      mode: "lexical",
      filters: {
        project_id: PROJECT,
        memory_type: "semantic",
        status: "active",
        importance_max: 0.9,
        confidence_min: 0.5,
      },
      pagination: { limit: 10, offset: 0 },
    });
    expect(
      screen.getByText(/Ranking signals explain backend ordering only/),
    ).toBeInTheDocument();
  });
  it.each(["lexical", "semantic", "hybrid"] as const)(
    "uses the exact %s explained endpoint with no fallback",
    async (mode) => {
      const fetchMock = vi.fn().mockResolvedValue(response([]));
      vi.stubGlobal("fetch", fetchMock);
      page();
      await fill("  meaning  ");
      await userEvent.selectOptions(screen.getByLabelText("Search mode"), mode);
      await userEvent.click(screen.getByRole("button", { name: "Search" }));
      await screen.findByText(/No Memories matched/);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("/api/memories/search/explained");
      expect(JSON.parse(String(init.body))).toEqual({
        query: "meaning",
        mode,
        filters: {},
        pagination: { limit: 20, offset: 0 },
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );
  it("renders accessible lexical explanations and omits null fields", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          response([
            explained(ID1, "Lexical", 3, { lexical_signal: 0.1234567 }),
          ]),
        ),
    );
    page();
    await fill();
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(
      await screen.findByRole("heading", { name: "Why this matched" }),
    ).toHaveAttribute("id", `search-explanation-${ID1}`);
    expect(screen.getByText("Text")).toBeInTheDocument();
    expect(screen.getByText("0.123457")).toBeInTheDocument();
    expect(screen.queryByText("Semantic rank")).not.toBeInTheDocument();
  });
  it.each([
    [["semantic"], "Meaning (meaning-only match)"],
    [["lexical"], "Text (text-only match)"],
    [["lexical", "semantic"], "Text and Meaning (match through both channels)"],
  ] as const)("renders hybrid channel variants", async (matched_by, label) => {
    const lexical = matched_by.some((value) => value === "lexical");
    const semantic = matched_by.some((value) => value === "semantic");
    const item = explained(ID1, "Hybrid", 1, {
      mode: "hybrid",
      matched_by,
      lexical_rank: lexical ? 2 : null,
      lexical_signal: lexical ? 0.4 : null,
      semantic_rank: semantic ? 3 : null,
      semantic_signal: semantic ? 0.6 : null,
      lexical_rrf_contribution: lexical ? 0.016 : null,
      semantic_rrf_contribution: semantic ? 0.015 : null,
      fused_rrf_score: 0.031,
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response([item])));
    page();
    await fill();
    await userEvent.selectOptions(
      screen.getByLabelText("Search mode"),
      "hybrid",
    );
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText(label)).toBeInTheDocument();
    expect(screen.getByText("0.031000")).toBeInTheDocument();
  });
  it("validates request limits locally", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    page();
    await fill();
    await userEvent.clear(screen.getByLabelText("Limit"));
    await userEvent.type(screen.getByLabelText("Limit"), "101");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("1 to 100");
    expect(screen.getByLabelText("Limit")).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects malformed payloads safely and retries only the last submission", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response([{ vector: [1, 2], evidence: "secret" }]))
      .mockResolvedValueOnce(response([]));
    vi.stubGlobal("fetch", fetchMock);
    page();
    await fill();
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("safely");
    expect(screen.queryByText("secret")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText(/No Memories matched/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe(fetchMock.mock.calls[0][0]);
  });
  it.each([
    [
      "unknown result key",
      () => ({ ...explained(ID1, "Bad"), vector: [1, 2] }),
    ],
    [
      "unknown explanation key",
      () => ({
        ...explained(ID1, "Bad"),
        explanation: { ...explained(ID1, "Bad").explanation, raw_score: 9 },
      }),
    ],
    [
      "non-finite signal",
      () => explained(ID1, "Bad", 1, { lexical_signal: Number.NaN }),
    ],
    [
      "out-of-range signal",
      () => explained(ID1, "Bad", 1, { lexical_signal: 1.1 }),
    ],
    [
      "inconsistent nullability",
      () => explained(ID1, "Bad", 1, { lexical_rank: null }),
    ],
  ])(
    "rejects %s without leaking payload fields",
    async (_name, makePayload) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(response([makePayload()])),
      );
      page();
      await fill();
      await userEvent.click(screen.getByRole("button", { name: "Search" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("safely");
      expect(
        screen.queryByText(/raw_score|vector|Bad/),
      ).not.toBeInTheDocument();
    },
  );
  it("shows whitelisted provider errors without leaking raw details", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        response(
          { detail: "embedding provider unavailable", api_key: "secret" },
          503,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    page();
    await fill();
    await userEvent.selectOptions(
      screen.getByLabelText("Search mode"),
      "semantic",
    );
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "not configured",
    );
    expect(screen.queryByText(/secret|api_key/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("prevents duplicate submission while active", async () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal("fetch", fetchMock);
    page();
    await fill();
    await userEvent.dblClick(screen.getByRole("button", { name: "Search" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Searching…" })).toBeDisabled();
  });
  it("aborts obsolete work and keeps the latest submitted request authoritative", async () => {
    const pending: Array<{
      signal: AbortSignal;
      resolve: (value: Response) => void;
    }> = [];
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((resolve) =>
          pending.push({ signal: init.signal as AbortSignal, resolve }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    page();
    await fill("first");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    pending[0].resolve(response([explained(ID1, "Old")]));
    await screen.findByText("Old");
    await userEvent.clear(screen.getByLabelText("Query"));
    await fill("second");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    pending[1].resolve(response([explained(ID2, "New")]));
    expect(await screen.findByText("New")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText("Old")).not.toBeInTheDocument(),
    );
  });
});
