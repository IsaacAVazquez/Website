import { render } from "@testing-library/react";
import fsPromises from "fs/promises";

import BestBallPage from "../best-ball/page";
import TradeCalculatorPage from "../trade-calculator/page";

const mockClient = jest.fn();
jest.mock("../best-ball/best-ball-client", () => ({
  BestBallClient: (props: { published: unknown }) => mockClient(props.published) ?? null,
}));
jest.mock("../trade-calculator/trade-calculator-client", () => ({
  TradeCalculatorClient: (props: { published: unknown }) => mockClient(props.published) ?? null,
}));
jest.mock("@/data/fantasySnapshotRevision.generated", () => ({
  fantasySnapshotRevision: "2026-12-23T22:00:00.000Z",
}));

const REFRESHED = "2026-12-23T22:00:00.000Z";
const source = (expertCount: number) => ({
  provider: "FantasyPros",
  url: "https://www.fantasypros.com/nfl/rankings/ros-ppr-overall.php",
  asOf: "2026-12-23T18:00:00.000Z",
  expertCount,
});

/** Serves one committed file, or a missing one, to the page's own read. */
async function publishedFrom(page: () => Promise<React.ReactElement>, contents: object | null) {
  jest.spyOn(fsPromises, "readFile").mockImplementation(async () => {
    if (!contents) throw Object.assign(new Error("missing"), { code: "ENOENT" });
    return JSON.stringify(contents);
  });
  render(await page());
  return mockClient.mock.calls.at(-1)?.[0];
}

// Both pages are kept at the CDN, so what they hand over comes from the committed files alone.
describe("what the two pages read for the notices in their first paint", () => {
  beforeEach(() => mockClient.mockReset());
  afterEach(() => jest.restoreAllMocks());

  it("gives the trade calculator the season and each format's panel, for this season's file only", async () => {
    const player = { id: "rb-1", name: "Elite Runner", team: "SF", position: "RB", rank: 1 };
    const board = { flex: [player], quarterbacks: [player], flexSource: source(90), quarterbackSource: source(80) };
    const rest = { restOfSeason: [player], restOfSeasonSource: source(7) };
    const weekly = {
      schemaVersion: 1,
      season: 2026,
      week: 16,
      generatedAt: REFRESHED,
      boards: { ppr: { ...board, ...rest }, half_ppr: { ...board, ...rest }, standard: board },
    };

    expect(await publishedFrom(TradeCalculatorPage, weekly)).toEqual({
      season: 2026,
      experts: { ppr: 7, half_ppr: 7, standard: undefined },
      refreshedAt: REFRESHED,
    });
    expect(await publishedFrom(TradeCalculatorPage, { ...weekly, season: 2025 })).toBeNull();
    expect(await publishedFrom(TradeCalculatorPage, null)).toBeNull();
  });

  it("gives best ball its board's dates, with the later of the board and the refresh as today", async () => {
    const page = () => BestBallPage({ searchParams: Promise.resolve({}) });
    const bestBall = {
      schemaVersion: 2,
      season: 2026,
      generatedAt: "2026-12-23T22:20:00.000Z",
      rankingSource: source(6),
      superflexSource: null,
      adpSource: source(1),
      players: [{ id: "rb-1", name: "Elite Runner", team: "SF", position: "RB", averageRank: 1 }],
    };

    expect(await publishedFrom(page, bestBall)).toEqual({
      season: 2026,
      generatedAt: bestBall.generatedAt,
      rankingSource: bestBall.rankingSource,
      superflexSource: null,
      adpSource: bestBall.adpSource,
      refreshedAt: bestBall.generatedAt,
    });
    expect(await publishedFrom(page, { ...bestBall, generatedAt: "2026-11-29T23:11:36.758Z" })).toMatchObject({
      refreshedAt: REFRESHED,
    });
    expect(await publishedFrom(page, null)).toBeNull();
  });
});
