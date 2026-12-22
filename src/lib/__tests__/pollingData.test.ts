/**
 * @jest-environment node
 */
import { newestPollDate } from "@/app/polling-aggregator/polling-aggregator-helpers";
import { buildPollingSnapshotData } from "@/lib/pollingData";
import {
  votehubApprovalPolls,
  votehubGenericBallotPolls,
} from "./fixtures/votehubPolls.fixture";
import {
  votehubGovernorRacePolls,
  votehubSenateRacePolls,
} from "./fixtures/votehubRacePolls.fixture";

// Serves rows the way polling.votehub.com does, one page of { items, total }
// at a time. It ignores any date or sample size filter, as the API does.
function mockVoteHub(
  withRaces: boolean,
  { senate = [], approval = [] }: { senate?: unknown[]; approval?: unknown[] } = {},
  pageSize = 500
) {
  jest.spyOn(global, "fetch").mockImplementation(async (input) => {
    const { searchParams } = new URL(String(input));
    const rows: Record<string, unknown[]> = {
      approval: [...votehubApprovalPolls, ...approval],
      "generic-ballot": votehubGenericBallotPolls,
      "us-senator": withRaces ? [...votehubSenateRacePolls, ...senate] : [],
      governor: withRaces ? votehubGovernorRacePolls : [],
    };
    const items = rows[searchParams.get("poll_type") ?? ""];
    const offset = Number(searchParams.get("offset"));
    return Response.json({ items: items.slice(offset, offset + pageSize), total: items.length });
  });
}

// Constructed in the fixture's shape: one pollster published RV and LV rows
// for the same fielding, and the LV row carries no id. The dedupe prefers the
// LV row, which the builder then rejects, so the race's newest pair has no
// usable poll behind it.
const ohioFielding = {
  poll_type: "us-senator",
  start_date: "2026-10-02",
  end_date: "2026-10-04",
  pollster: "Example Research",
  sponsors: [],
  answers: [
    { choice: "Alice Adams", pct: 47 },
    { choice: "Bob Baker", pct: 45 },
  ],
  subject: "2026 Ohio",
};
const votehubShadowedOhioRows = [
  { ...ohioFielding, id: "us-202exa-rv", sample_size: 700, population: "rv" },
  { ...ohioFielding, sample_size: 700, population: "lv" },
];

describe("buildPollingSnapshotData against VoteHub rows saved on 2026-09-27", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-09-27T19:02:00.000Z"));
    mockVoteHub(false);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("stamps generatedAt at build time, however old the newest poll is", async () => {
    const snapshot = await buildPollingSnapshotData();

    expect(snapshot.generatedAt).toBe("2026-09-27T19:02:00.000Z");
    expect(snapshot.sourceAsOf).toBe("2026-09-08");
  });

  it("keeps each series' newest poll date readable from its own rows", async () => {
    const snapshot = await buildPollingSnapshotData();

    expect(newestPollDate(snapshot.approvalPolls)).toBe("2026-08-28");
    expect(newestPollDate(snapshot.genericBallotPolls)).toBe("2026-09-08");
  });

  it("reads every page of a series", async () => {
    const whole = await buildPollingSnapshotData();
    mockVoteHub(false, {}, 2);

    expect(await buildPollingSnapshotData()).toEqual(whole);
  });

  it("drops polls outside the date window or under the sample floor, which the API ignores", async () => {
    const whole = await buildPollingSnapshotData();
    const [row] = votehubApprovalPolls;
    mockVoteHub(false, {
      approval: [
        { ...row, id: "old", start_date: "2025-09-01", end_date: "2025-09-05" },
        { ...row, id: "small", pollster: "Small Sample", sample_size: 299 },
        { ...row, id: "unsized", pollster: "No Sample Size", sample_size: null },
      ],
    });

    expect(await buildPollingSnapshotData()).toEqual(whole);
  });

  it.each([
    ["a bare list, the shape before the move", []],
    ["a page that stops short of its total", { items: [], total: 5 }],
  ])("throws on %s", async (_label, body) => {
    jest.spyOn(global, "fetch").mockImplementation(async () => Response.json(body));

    await expect(buildPollingSnapshotData()).rejects.toThrow(/unexpected payload/i);
  });

  it("writes empty race lists when VoteHub has no race polls", async () => {
    const snapshot = await buildPollingSnapshotData();

    expect(snapshot.senateRaces).toEqual([]);
    expect(snapshot.governorRaces).toEqual([]);
  });
});

describe("buildPollingSnapshotData against the Michigan race rows saved on 2026-10-09", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-09T20:00:00.000Z"));
    mockVoteHub(true);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("drops a race poll filed under a state where its names are not running", async () => {
    const whole = await buildPollingSnapshotData();
    const [row] = votehubSenateRacePolls;
    mockVoteHub(true, {
      senate: [{ ...row, id: "misfiled", subject: "2026 New York", end_date: "2026-10-08" }],
    });

    expect((await buildPollingSnapshotData()).senateRaces).toEqual(whole.senateRaces);
  });

  it("reads a known misspelling as the same candidate", async () => {
    const poll = { ...votehubSenateRacePolls[0], subject: "2026 Ohio", start_date: "2026-10-01" };
    const answers = (name: string, pct: number) => [
      { choice: "Sherrod Brown", pct: 48 },
      { choice: name, pct },
    ];
    mockVoteHub(true, {
      senate: [
        { ...poll, id: "oh-1", end_date: "2026-10-05", answers: answers("John Husted", 44) },
        { ...poll, id: "oh-2", end_date: "2026-10-04", answers: answers("Jon Husted", 46) },
      ],
    });

    const ohio = (await buildPollingSnapshotData()).senateRaces.find((race) => race.id === "senate-oh");
    expect(ohio?.pollCount).toBe(2);
    expect(ohio?.candidates).toEqual([
      { name: "Sherrod Brown", support: 48 },
      { name: "Jon Husted", support: 45 },
    ]);
  });

  it("asks VoteHub for both national series and both race offices", async () => {
    await buildPollingSnapshotData();

    const urls = (global.fetch as jest.Mock).mock.calls.map((call) => String(call[0]));
    expect(urls).toEqual([
      "https://polling.votehub.com/polls?poll_type=approval&subject=Donald+Trump&limit=500&offset=0",
      "https://polling.votehub.com/polls?poll_type=generic-ballot&subject=2026&limit=500&offset=0",
      "https://polling.votehub.com/polls?poll_type=us-senator&limit=500&offset=0",
      "https://polling.votehub.com/polls?poll_type=governor&limit=500&offset=0",
    ]);
  });

  it("averages the newest poll's two leading names over the polls that asked about both", async () => {
    const snapshot = await buildPollingSnapshotData();

    expect(snapshot.senateRaces).toHaveLength(1);
    const [race] = snapshot.senateRaces;
    expect(race).toMatchObject({
      id: "senate-mi",
      state: "Michigan",
      stateAbbr: "MI",
      office: "Senate",
      year: 2026,
      candidates: [
        { name: "Abdul El-Sayed", support: 48 },
        { name: "Mike Rogers", support: 44.3 },
      ],
      margin: 3.7,
      pollCount: 4,
      lastPolled: "2026-10-01",
    });
    // The four polls from the 30 days before the newest one; the July and
    // June primary hypotheticals against Stevens and McMorrow stay out.
    expect(race.polls.map((poll) => poll.pollster)).toEqual([
      "Mitchell Research & Communications",
      "Z to A Research",
      "Trafalgar Group",
      "Beacon Research/Shaw & Co. Research",
    ]);
    expect(race.polls[0].candidates).toHaveLength(6);
    expect(race.polls[1].sponsor).toBe("Rust Belt Rising");
    expect(race.polls[1].sampleType).toBe("LV");
    expect(snapshot.sourceAsOf).toBe("2026-10-01");
  });

  it("drops a poll the source dated after the fetch and a matchup the newest poll did not ask", async () => {
    const snapshot = await buildPollingSnapshotData();

    expect(snapshot.governorRaces).toHaveLength(1);
    const [race] = snapshot.governorRaces;
    expect(race).toMatchObject({
      id: "governor-mi",
      office: "Governor",
      candidates: [
        { name: "Jocelyn Benson", support: 50.3 },
        { name: "John James", support: 43 },
      ],
      margin: 7.3,
      pollCount: 3,
      lastPolled: "2026-10-01",
    });
    const names = race.polls.flatMap((poll) => poll.candidates.map((candidate) => candidate.name));
    expect(names).not.toContain("Perry Johnson");
    expect(race.polls.map((poll) => poll.endDate)).not.toContain("2026-10-27");
  });

  it("leaves out a race with no usable poll behind its newest pair and builds the rest", async () => {
    mockVoteHub(true, { senate: votehubShadowedOhioRows });

    const snapshot = await buildPollingSnapshotData();

    expect(snapshot.senateRaces.map((race) => race.id)).toEqual(["senate-mi"]);
    expect(snapshot.governorRaces).toHaveLength(1);
  });
});
