import { render } from "@testing-library/react";
import { pollingSnapshot } from "@/data/pollingSnapshot";
import { getPollingSnapshot } from "@/lib/pollingSnapshot";
import type { BasePoll } from "@/types/polling";
import { PollingAggregatorClient } from "../polling-aggregator-client";
import PollingAggregatorPage from "../page";

jest.mock("@/lib/pollingSnapshot", () => ({ getPollingSnapshot: jest.fn() }));
jest.mock("../polling-aggregator-client", () => ({ PollingAggregatorClient: jest.fn(() => null) }));

function poll(date: string): BasePoll {
  return {
    id: date, pollster: "Test", startDate: date, endDate: date, sampleSize: 1000,
    sampleType: "LV", moe: null, methodology: "online",
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers().setSystemTime(new Date("2026-10-31T00:00:00Z"));
});
afterEach(() => { jest.useRealTimers(); });

async function loadPage(approval: string[], ballot: string[], view = "approval", race?: string) {
  const snapshot = {
    ...pollingSnapshot,
    generatedAt: "2026-10-31T00:00:00Z",
    approvalPolls: approval.map((day) => ({ ...poll(day), approve: 44, disapprove: 50, unsure: 6 })),
    genericBallotPolls: ballot.map((day) => ({ ...poll(day), dem: 45, rep: 45, other: 10 })),
  };
  jest.mocked(getPollingSnapshot).mockResolvedValueOnce(snapshot);
  render(await PollingAggregatorPage({ searchParams: Promise.resolve({ view, race }) }));
  return jest.mocked(PollingAggregatorClient).mock.calls[0][0];
}

it("uses the latest field date per series even for an unordered, freshly built snapshot", async () => {
  const props = await loadPage(["2026-10-01", "2026-10-16", "2026-10-05"], ["2026-10-17"]);
  expect(props.staleSourceNote).toContain("approval poll I have from VoteHub ended Oct 16, 2026");
  expect(props.staleSourceNote).not.toContain("generic ballot");
  expect(props.snapshot.approvalPolls[0].endDate).toBe("2026-10-01");
});

it("warns about both old series and gives each its own field date", async () => {
  const props = await loadPage(["2026-10-02"], ["2026-10-06"]);
  expect(props.staleSourceNote).toMatch(/approval.*Oct 2, 2026.*generic ballot.*Oct 6, 2026/);
});

it("does not invent a stale series for absent polls or polls exactly fourteen days old", async () => {
  const props = await loadPage([], ["2026-10-17"]);
  expect(props.staleSourceNote).toBeNull();
});

it("preserves valid race links and warns when only the ballot has aged", async () => {
  const props = await loadPage(["2026-10-28"], ["2026-10-01"], "governors", "  az-governor ");
  expect(props.initialState).toEqual({ view: "governors", race: "az-governor" });
  expect(props.staleSourceNote).toContain("generic ballot");
  expect(props.staleSourceNote).not.toContain("approval");
});

it("falls back to Senate for retired overview links with invalid race IDs", async () => {
  const props = await loadPage([], [], "overview", "invalid race");
  expect(props.initialState).toEqual({ view: "senate", race: null });
});
