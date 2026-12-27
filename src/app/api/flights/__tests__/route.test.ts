/**
 * @jest-environment node
 */
jest.mock("@netlify/blobs", () => ({ getStore: jest.fn() }));

import { getStore } from "@netlify/blobs";
import { NextRequest } from "next/server";
import { fakeBlobStore } from "@/lib/__tests__/fixtures/fakeBlobStore";
import { flightLiveRateLimiter } from "@/lib/rateLimit";
import { resetSharedBudgetsForTesting } from "@/lib/sharedBudget";
import { GET as conditions } from "../conditions/route";
import { GET as live } from "../live/route";

const ask = (path: string, ip = "203.0.113.1") =>
  new NextRequest(`http://localhost/api/flights/${path}`, { headers: { "x-nf-client-connection-ip": ip } });
const fetchMock = jest.fn();

beforeEach(() => {
  flightLiveRateLimiter.reset();
  resetSharedBudgetsForTesting();
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("/api/flights/live", () => {
  it("answers with the plane's position", async () => {
    fetchMock.mockResolvedValue(Response.json({ ac: [{ flight: "UAL1741" }, { lat: 39.5, lon: -98, alt_baro: 35000, gs: 450, r: "N12345", t: "B739" }] }));
    const response = await live(ask("live?callsign=ual1741"));
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.adsb.lol/v2/callsign/UAL1741");
    expect((await response.json()).position).toMatchObject({ lat: 39.5, altitude: 35000, tail: "N12345", track: null });
  });

  it("reads a plane on the ground as no altitude, and silence as no position", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ ac: [{ lat: 39.5, lon: -98, alt_baro: "ground" }] }));
    expect((await (await live(ask("live?callsign=UAL1"))).json()).position.altitude).toBeNull();
    fetchMock.mockResolvedValueOnce(Response.json({ ac: [] }));
    expect((await (await live(ask("live?callsign=UAL1"))).json()).position).toBeNull();
  });

  it("refuses anything that is not a callsign before it calls the feed", async () => {
    for (const bad of ["", "UA1741", "UAL1741/../x", "UAL0"]) {
      expect((await live(ask(`live?callsign=${encodeURIComponent(bad)}`))).status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says the feed failed and lets nothing cache that", async () => {
    fetchMock.mockResolvedValue(new Response("busy", { status: 429 }));
    const response = await live(ask("live?callsign=UAL1741"));
    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  });

  it("distinguishes an unusable feed from a valid report of no position", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ ac: null }));
    const response = await live(ask("live?callsign=UAL1"));
    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).not.toHaveProperty("position");
  });
});

describe("/api/flights/live on Netlify", () => {
  const NOW = Date.UTC(2026, 11, 22, 1);
  let store: ReturnType<typeof fakeBlobStore>;
  const callsign = (i: number) => `UAL${i + 1}`;

  beforeEach(() => {
    store = fakeBlobStore();
    (getStore as jest.Mock).mockReturnValue(store);
    globalThis.netlifyBlobsContext = "context";
    jest.useFakeTimers({ now: NOW, doNotFake: ["setTimeout", "clearTimeout"] });
    fetchMock.mockImplementation(async () => Response.json({ ac: [{ lat: 39.5, lon: -98 }] }));
  });
  afterEach(() => {
    jest.useRealTimers();
    delete globalThis.netlifyBlobsContext;
  });

  it("shares one answer for two minutes, whatever else is in the query", async () => {
    const first = await live(ask("live?callsign=UAL1741"));
    expect(first.headers.get("Netlify-Vary")).toBe("query=callsign");
    expect(first.headers.get("Cache-Control")).toContain("max-age=120,");
    jest.setSystemTime(NOW + 30_000);
    const second = await live(ask("live?callsign=ual1741&junk=1", "203.0.113.2"));
    expect(await second.json()).toEqual(await first.json());
    expect(second.headers.get("Cache-Control")).toContain("max-age=90,");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    jest.setSystemTime(NOW + 120_000);
    await live(ask("live?callsign=UAL1741"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shares a missing position without renewing it when another flight updates the store", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ ac: [] }));
    const lookup = () => live(ask("live?callsign=UAL1"));
    expect(await (await lookup()).json()).toEqual({ position: null, checkedAt: new Date(NOW).toISOString() });

    jest.setSystemTime(NOW + 90_000);
    await live(ask("live?callsign=UAL2"));
    const cached = await lookup();
    expect((await cached.json()).position).toBeNull();
    expect(cached.headers.get("Netlify-CDN-Cache-Control")).toContain("s-maxage=30,");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    jest.setSystemTime(NOW + 120_000);
    expect((await (await lookup()).json()).position).toMatchObject({ lat: 39.5, lon: -98 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("follows one plane for thirteen hours, then stops that client and nobody else", async () => {
    let now = NOW;
    const poll = async (i: number, ip?: string) => {
      flightLiveRateLimiter.reset();
      jest.setSystemTime((now += 240_000));
      return live(ask(`live?callsign=${callsign(i)}`, ip));
    };
    for (let i = 0; i < 195; i += 1) expect((await poll(0)).status).toBe(200);
    for (let i = 0; i < 5; i += 1) await poll(i);
    const refused = await poll(9);
    expect(refused.status).toBe(503);
    expect(refused.headers.get("Cache-Control")).toBe("no-store");
    expect(fetchMock).toHaveBeenCalledTimes(200);
    expect((await poll(9, "203.0.113.2")).status).toBe(200);
  });

  it.each([1, 119, 121, 239])("costs two tabs %i seconds apart no more than one", async (offsetSeconds) => {
    for (let minute = 0; minute < 12 * 60; minute += 4) {
      for (const offset of [0, offsetSeconds]) {
        flightLiveRateLimiter.reset();
        jest.setSystemTime(NOW + minute * 60_000 + offset * 1000);
        expect((await live(ask("live?callsign=UAL1"))).status).toBe(200);
      }
    }
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(181);
  });

  it.each([
    ["no answer", null],
    ["an answer without a time", { position: null }],
    ["a future timestamp", { position: null, checkedAt: new Date(NOW + 3_600_000).toISOString() }],
    ["an answer without a position", { checkedAt: new Date(NOW).toISOString() }],
    ["half a position", { position: { lat: 1 }, checkedAt: new Date(NOW).toISOString() }],
  ])("asks the feed when the saved record holds %s", async (_, saved) => {
    store.entries.set("flight-positions", {
      data: { savedAt: new Date(NOW).toISOString(), value: { UAL1: saved } },
      etag: "v0",
    });
    const response = await live(ask("live?callsign=UAL1"));
    expect((await response.json()).position).toMatchObject({ lat: 39.5 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // The feed can take eight seconds more, and a function gets 30.
  it.each([
    ["hangs", Infinity],
    ["takes 2.9 seconds a call", 2_900],
  ])("spends ten seconds at most on a store that %s", async (_, delayMs) => {
    jest.useFakeTimers({ now: NOW });
    const slowly = <T,>(answer: T) =>
      new Promise<T>((resolve) => {
        if (Number.isFinite(delayMs)) setTimeout(resolve, delayMs, answer);
      });
    store.get.mockImplementation(() => slowly(null));
    store.getWithMetadata.mockImplementation(() => slowly(null));
    store.setJSON.mockImplementation(() => slowly({ modified: true, etag: "v1" }));
    let status: number | undefined;
    void live(ask("live?callsign=UAL1")).then((response) => (status = response.status));
    await jest.advanceTimersByTimeAsync(10_000);
    expect(status).toBe(200);
  });

  it("stops every client below the feed's 500 calls a day and keeps one small record", async () => {
    for (let i = 0; i < 600; i += 1) {
      jest.setSystemTime(NOW + i * 10_000);
      await live(ask(`live?callsign=${callsign(i)}`, `203.0.113.${i % 200}`));
    }
    expect(fetchMock).toHaveBeenCalledTimes(450);
    expect([...store.entries.keys()].sort()).toEqual(["budget/adsb-lol", "flight-positions"]);
    const saved = store.entries.get("flight-positions")?.data as { value: object };
    expect(Object.keys(saved.value).length).toBeLessThanOrEqual(12);
  });
});

describe("/api/flights/conditions", () => {
  const faa = [{ airportId: "SFO", groundStop: { impactingCondition: "FOG" } }];
  const metar = [{ icaoId: "KSFO", obsTime: 1797897600, temp: 10, wspd: 10, visib: 0.5, wxString: "FG", cover: "OVX" }];
  const answer = (events: Response, reports: Response) => fetchMock.mockImplementation(async (url: string) => (url.includes("faa.gov") ? events : reports));

  it("pairs each airport with its delays and weather", async () => {
    answer(Response.json(faa), Response.json(metar));
    const response = await conditions(ask("conditions?airports=KSFO,KJFK"));
    expect(response.headers.get("Netlify-Vary")).toBe("query=airports");
    const { conditions: found } = await response.json();
    expect(found.KSFO.delays[0]).toContain("Ground stop because of fog.");
    expect(found.KSFO.weather).toMatchObject({ fahrenheit: 50, windMph: 12, gustMph: null, visibilityMiles: "0.5", sky: "fog" });
    expect(found.KJFK).toEqual({ delays: [], weather: null });
  });

  it("keeps the half that answered and never reads a dead feed as no delays", async () => {
    answer(new Response("", { status: 500 }), Response.json(metar));
    const { conditions: found } = await (await conditions(ask("conditions?airports=KSFO"))).json();
    expect(found.KSFO.delays).toBeNull();
    expect(found.KSFO.weather.sky).toBe("fog");
  });

  it("keeps the FAA warning when the weather feed fails", async () => {
    answer(Response.json(faa), new Response(null, { status: 503 }));
    const response = await conditions(ask("conditions?airports=KSFO"));
    expect(response.status).toBe(200);
    const { KSFO } = (await response.json()).conditions;
    expect(KSFO.delays[0]).toContain("Ground stop");
    expect(KSFO.weather).toBeNull();
  });

  it("treats 204 as an empty report and requests each airport once", async () => {
    answer(new Response(null, { status: 204 }), new Response(null, { status: 204 }));
    const response = await conditions(ask("conditions?airports=ksfo,KSFO,kjfk"));
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("ids=KSFO,KJFK&"), expect.anything());
    expect((await response.json()).conditions).toEqual({
      KSFO: { delays: [], weather: null },
      KJFK: { delays: [], weather: null },
    });
  });

  it("drops only the weather with an out-of-range observation time", async () => {
    answer(Response.json(faa), Response.json([
      { icaoId: "KSFO", obsTime: 1e20 },
      { icaoId: "KJFK", obsTime: 1797897600, temp: 0, wspd: 0, visib: 0 },
    ]));
    const response = await conditions(ask("conditions?airports=KSFO,KJFK"));
    expect(response.status).toBe(200);
    const { KSFO, KJFK } = (await response.json()).conditions;
    expect(KSFO.weather).toBeNull();
    expect(KSFO.delays[0]).toContain("Ground stop");
    expect(KJFK.weather).toMatchObject({ fahrenheit: 32, windMph: 0, visibilityMiles: "0" });
  });

  it("answers 502 when both feeds fail and 400 on a bad list", async () => {
    answer(new Response("", { status: 500 }), new Response("", { status: 500 }));
    expect((await conditions(ask("conditions?airports=KSFO"))).status).toBe(502);
    for (const bad of ["", "SFO", "KSFO,KJFK,KLAX", "KSFO&x"]) {
      expect((await conditions(ask(`conditions?airports=${encodeURIComponent(bad)}`))).status).toBe(400);
    }
  });
});
