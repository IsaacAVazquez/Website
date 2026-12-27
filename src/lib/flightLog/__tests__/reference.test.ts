/** @jest-environment node */
import { gzipSync } from "node:zlib";
import { packMonth, packSummary, summarize, type FlightRecord } from "../history";
import { makeFlight } from "../log";

jest.mock("@/data/flightHistorySnapshot.json", () => ({
  months: ["2026-04"],
  carriers: { UA: [0, 1] },
}));

const date = "2026-04-05";
const code = { carrier: "UA", number: 1741 };
const leg: FlightRecord = {
  ...code, date, from: "SFO", to: "ORD", operator: "UA", tail: "N12345",
  schedDep: "10:00", schedArr: "16:00", schedMinutes: 240, depDelay: 0,
  arrDelay: 15, cause: "weather", status: "flown", divertedTo: null,
};
const onward = { ...leg, from: "ORD", to: "EWR", schedDep: "17:00", schedArr: "20:00" };
const otherDay = { ...leg, date: "2026-04-06" };
const early = { ...leg, number: 99, schedDep: "07:00", tail: null };
const files = new Map<string, unknown>([
  ["/data/flights/history/2026-04/UA-0.json.gz", packMonth([early])],
  ["/data/flights/history/2026-04/UA-1.json.gz", packMonth([leg, onward, otherDay, { ...leg, number: 1742 }])],
  ["/data/flights/summary/UA-1.json.gz", summarize([leg, otherDay, { ...leg, number: 1742 }]).map(packSummary)],
  ["/data/flights/aircraft.json.gz", { N12345: ["B738", 2010] }],
  ["/data/flights/airports.json.gz", {
    SFO: ["San Francisco", "San Francisco", "US", 37.62, -122.38, "America/Los_Angeles", "KSFO"],
    ORD: ["O'Hare", "Chicago", "US", 41.98, -87.90, "America/Chicago", "KORD"],
    LHR: ["Heathrow", "London", "GB", 51.47, -0.46, "Europe/London", "EGLL"],
  }],
  ["/data/flights/airlines.json.gz", { UA: ["United Airlines", "UAL"] }],
  ["/data/flights/routes/UA.json.gz", { 1741: "SFO-ORD-EWR" }],
]);

let tables: typeof import("../reference");
beforeEach(async () => {
  // The module caches a visit's downloads. Give each test its own visit.
  jest.resetModules();
  tables = await import("../reference");
  jest.spyOn(global, "fetch").mockImplementation(async (url) => {
    const file = files.get(String(url));
    return file ? Response.json(file) : new Response(null, { status: 404 });
  });
});
afterEach(() => jest.restoreAllMocks());

it("shares a compressed download across lookups and also reads tables decoded by the browser", async () => {
  const bytes = gzipSync(JSON.stringify({ 1741: "SFO-ORD-EWR" }));
  jest.mocked(fetch).mockResolvedValueOnce(new Response(new Uint8Array(bytes)));
  const routes = await Promise.all([tables.loadRoute(code), tables.loadRoute({ ...code, number: 123 })]);
  expect(routes).toEqual([["SFO", "ORD", "EWR"], []]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(await tables.loadSummaries(code)).toEqual([
    expect.objectContaining({ ...code, scheduled: 2, late: 2, firstDate: date, lastDate: otherDay.date }),
  ]);
});

it("retries a failed download or parse but remembers a missing table", async () => {
  jest.mocked(fetch)
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response("broken JSON"));
  await expect(tables.loadRoute(code)).rejects.toThrow("503");
  await expect(tables.loadRoute(code)).rejects.toThrow(SyntaxError);
  await expect(tables.loadRoute(code)).resolves.toEqual(["SFO", "ORD", "EWR"]);
  const missing = { carrier: "ZZ", number: 1 };
  await expect(tables.loadRoute(missing)).resolves.toEqual([]);
  await expect(tables.loadRoute(missing)).resolves.toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(4);
});

it("skips downloads outside the published months and flight number ranges", async () => {
  expect(await tables.findByNumber(code, "2026-05-05")).toEqual([]);
  expect(await tables.findByRoute("UA", "SFO", "ORD", "2026-05-05")).toEqual([]);
  expect(await tables.loadSummaries({ ...code, number: 2222 })).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});

it("finds both legs by number and searches all number ranges by route in departure order", async () => {
  const legs = await tables.findByNumber(code, date);
  expect(legs.map(({ from, to }) => [from, to]).sort()).toEqual([["ORD", "EWR"], ["SFO", "ORD"]]);
  expect(legs[0]).toMatchObject({ source: "dot", aircraft: "Boeing 737-800", built: 2010 });
  const direct = await tables.findByRoute("UA", "SFO", "ORD", date);
  expect(direct.map(({ number }) => number)).toEqual([99, 1741, 1742]);
  expect(direct[0].aircraft).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(3); // Two number ranges and one aircraft table.
});

it("fills only eligible domestic flights, matching the exact leg and reporting misses as progress", async () => {
  const { airports, airlines } = await tables.loadReference();
  expect(airlines.get("UA")).toEqual({ name: "United Airlines", icao: "UAL" });
  const saved = makeFlight({ ...code, date, from: "SFO", to: "ORD", source: "import" });
  const missing = makeFlight({ ...saved, from: "ORD", to: "SFO" });
  const candidates = tables.fillable([
    saved, missing, { ...saved, source: "dot" }, { ...saved, number: null },
    { ...saved, to: "LHR" }, { ...saved, date: "2026-05-05" }, { ...saved, tail: "N1", arrDelay: 0 },
  ], airports);
  expect(candidates).toEqual([saved, missing]);
  const progress = jest.fn();
  const found = await tables.fillFromRecords(candidates, progress);
  expect(found).toEqual([expect.objectContaining({ id: saved.id, source: "dot", arrDelay: 15, tail: "N12345" })]);
  expect(progress.mock.calls).toEqual([[1], [2]]);
});
