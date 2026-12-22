/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { GET as conditions } from "../conditions/route";
import { GET as live } from "../live/route";

const ask = (path: string) => new NextRequest(`http://localhost/api/flights/${path}`);
const fetchMock = jest.fn();

beforeEach(() => {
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
});

describe("/api/flights/conditions", () => {
  const faa = [{ airportId: "SFO", groundStop: { impactingCondition: "FOG" } }];
  const metar = [{ icaoId: "KSFO", obsTime: 1797897600, temp: 10, wspd: 10, visib: 0.5, wxString: "FG", cover: "OVX" }];
  const answer = (events: Response, reports: Response) => fetchMock.mockImplementation(async (url: string) => (url.includes("faa.gov") ? events : reports));

  it("pairs each airport with its delays and weather", async () => {
    answer(Response.json(faa), Response.json(metar));
    const { conditions: found } = await (await conditions(ask("conditions?airports=KSFO,KJFK"))).json();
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

  it("answers 502 when both feeds fail and 400 on a bad list", async () => {
    answer(new Response("", { status: 500 }), new Response("", { status: 500 }));
    expect((await conditions(ask("conditions?airports=KSFO"))).status).toBe(502);
    for (const bad of ["", "SFO", "KSFO,KJFK,KLAX", "KSFO&x"]) {
      expect((await conditions(ask(`conditions?airports=${encodeURIComponent(bad)}`))).status).toBe(400);
    }
  });
});
