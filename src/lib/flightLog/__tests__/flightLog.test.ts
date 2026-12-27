import { describeEvents, describeSky } from "../live";
import { exportCsv, importCsv } from "../csv";
import { packMonth, packSummary, summarize, unpackMonth, unpackSummary, type FlightRecord } from "../history";
import { decodeLog, describeDelay, describeSlowest, fromRecord, makeFlight, mergeFlights } from "../log";
import { parseFlightCode, type Reference } from "../reference";
import { computeStats, greatCircleMiles, hasLeft, measure, scheduledMinutes } from "../stats";
import { formulaCells } from "@/lib/__tests__/fixtures/spreadsheetCells";

const airport = (code: string, city: string, country: string, lat: number, lon: number, tz: string) =>
  [code, { code, name: city, city, country, lat, lon, tz, icao: `K${code}` }] as const;
const reference: Reference = {
  airports: new Map([
    airport("SFO", "San Francisco", "US", 37.62, -122.375, "America/Los_Angeles"),
    airport("JFK", "New York", "US", 40.639, -73.779, "America/New_York"),
    airport("ORD", "Chicago", "US", 41.979, -87.905, "America/Chicago"),
    airport("HND", "Tokyo", "JP", 35.552, 139.78, "Asia/Tokyo"),
    airport("SYD", "Sydney", "AU", -33.946, 151.177, "Australia/Sydney"),
    airport("LHR", "London", "GB", 51.471, -0.46, "Europe/London"),
    airport("CPH", "Copenhagen", "DK", 55.618, 12.656, "Europe/Copenhagen"),
  ]),
  airlines: new Map([
    ["UA", { name: "United Airlines", icao: "UAL" }],
    ["B6", { name: "JetBlue Airways", icao: "JBU" }],
    ["SK", { name: "SAS", icao: "SAS" }],
  ]),
};

const record = (over: Partial<FlightRecord> = {}): FlightRecord => ({
  carrier: "UA", number: 1741, date: "2026-10-04", from: "SFO", to: "JFK", operator: "UA", tail: "N12345",
  schedDep: "08:00", schedArr: "16:35", schedMinutes: 335, depDelay: -3, arrDelay: 20, cause: "weather",
  status: "flown", divertedTo: null, ...over,
});

describe("packed history", () => {
  const records = [
    record(),
    record({ date: "2026-10-05", number: 1002, tail: null, cause: null, arrDelay: -12 }),
    record({ date: "2026-10-06", status: "cancelled", depDelay: null, arrDelay: null, tail: null, cause: "airline" }),
    record({ date: "2026-10-07", status: "diverted", divertedTo: "ORD", schedMinutes: null }),
  ];

  it("round-trips every field", () => {
    const back = unpackMonth(JSON.parse(JSON.stringify(packMonth(records))), "UA", "2026-10");
    const byDate = [...back].sort((a, b) => a.date.localeCompare(b.date));
    expect(byDate).toEqual(records);
  });

  it("reads one flight number out of a shard", () => {
    expect(unpackMonth(packMonth(records), "UA", "2026-10", 1002)).toEqual([records[1]]);
  });

  it("counts a cancellation as scheduled and leaves it out of the arrival figures", () => {
    const [summary] = summarize(records.filter((r) => r.number === 1741));
    expect(summary).toMatchObject({ scheduled: 3, cancelled: 1, diverted: 1, late: 1, medianArrDelay: 20, firstDate: "2026-10-04", lastDate: "2026-10-07" });
    expect(unpackSummary("UA", packSummary(summary))).toEqual(summary);
  });
});

describe("parseFlightCode", () => {
  it.each([
    ["UA 1741", "UA", 1741], ["ua1741", "UA", 1741], ["UAL1741", "UA", 1741], ["B6 0023", "B6", 23], ["jbu-23", "B6", 23],
  ])("reads %s", (text, carrier, number) => {
    expect(parseFlightCode(text, reference.airlines)).toEqual({ carrier, number });
  });
  it.each(["", "UA", "1741", "UA 0", "UA 12345", "ZZZ 12", "<b>"])("refuses %p", (text) => {
    expect(parseFlightCode(text, reference.airlines)).toBeNull();
  });
});

describe("the saved log", () => {
  it("keeps valid flights and drops broken rows", () => {
    const good = fromRecord(record(), { name: "Boeing 737-900", built: 2012 });
    const raw = JSON.stringify([good, { ...good, date: "2026-02-31" }, { ...good, from: "nope" }, null, 4]);
    expect(decodeLog(raw)).toEqual([good]);
    expect(decodeLog("{not json")).toEqual([]);
    expect(decodeLog('{"a":1}')).toEqual([]);
    expect(decodeLog("")).toEqual([]);
  });

  it("fills blanks from a DOT record and keeps what the visitor wrote", () => {
    const typed = makeFlight({ date: "2026-10-04", from: "SFO", to: "JFK", carrier: "UA", number: 1741, seat: "12A", notes: "Window seat" });
    const { flights, added } = mergeFlights([typed], [fromRecord(record({ status: "cancelled" }), null)]);
    expect(added).toBe(0);
    expect(flights[0]).toMatchObject({ seat: "12A", notes: "Window seat", tail: "N12345", arrDelay: 20, status: "cancelled", source: "dot" });
  });

  it("keeps a trailing space, so notes can be typed a word at a time", () => {
    const flight = { ...makeFlight({ date: "2026-10-04", from: "SFO", to: "JFK" }), notes: "Long " };
    expect(decodeLog(JSON.stringify([flight]))[0].notes).toBe("Long ");
  });
});

describe("measuring", () => {
  const at = (code: string) => reference.airports.get(code)!;
  const flight = (from: string, to: string, date: string, schedDep: string, schedArr: string) =>
    makeFlight({ from, to, date, schedDep, schedArr });

  it("measures the great circle", () => {
    // Published great-circle distance for SFO to JFK is 2,586 statute miles.
    expect(Math.round(greatCircleMiles(at("SFO"), at("JFK")))).toBeGreaterThan(2570);
    expect(Math.round(greatCircleMiles(at("SFO"), at("JFK")))).toBeLessThan(2595);
  });

  it("reads time zones, overnights, and the date line", () => {
    expect(scheduledMinutes(flight("SFO", "JFK", "2026-10-04", "08:00", "16:35"), at("SFO"), at("JFK"))).toBe(335);
    expect(scheduledMinutes(flight("SFO", "JFK", "2026-10-04", "22:30", "07:05"), at("SFO"), at("JFK"))).toBe(335);
    // Leaves Tokyo at 17:00 and lands in San Francisco at 10:00 the same day.
    expect(scheduledMinutes(flight("HND", "SFO", "2026-10-04", "17:00", "10:00"), at("HND"), at("SFO"))).toBe(540);
    // Leaves just after midnight and lands the evening before.
    expect(scheduledMinutes(flight("HND", "SFO", "2026-10-04", "00:05", "17:30"), at("HND"), at("SFO"))).toBe(565);
    expect(scheduledMinutes(flight("SFO", "SYD", "2026-10-04", "22:55", "07:25"), at("SFO"), at("SYD"))).toBe(870);
    // Clocks go back overnight on 1 November 2026.
    expect(scheduledMinutes(flight("SFO", "JFK", "2026-10-31", "22:30", "06:05"), at("SFO"), at("JFK"))).toBe(335);
  });

  it("uses the actual gate times when both are known and says when it estimated", () => {
    expect(measure(fromRecord(record({ depDelay: 10, arrDelay: 0 }), null), reference.airports)).toMatchObject({ minutes: 325, estimated: false });
    expect(measure(makeFlight({ from: "SFO", to: "JFK", date: "2020-01-01" }), reference.airports).estimated).toBe(true);
  });
});

describe("hasLeft", () => {
  it.each([
    ["SFO", "2026-12-24", "09:59", true], ["SFO", "2026-12-24", "10:00", true], ["SFO", "2026-12-24", "23:55", false],
    ["JFK", "2026-12-24", "12:59", true], ["JFK", "2026-12-24", "13:01", false],
    ["HND", "2026-12-25", "02:30", true], ["HND", "2026-12-25", "03:30", false],
    ["SFO", "2026-12-20", "23:55", true], ["SFO", "2026-12-28", "00:05", false],
  ])("reads the clock at %s for %s %s", (from, date, schedDep, left) => {
    // 10:00 AM in San Francisco, 1:00 PM in New York, and 3:00 AM the next day in Tokyo.
    expect(hasLeft({ from, date, schedDep }, reference.airports, Date.parse("2026-12-24T18:00:00Z"))).toBe(left);
  });

  it("goes by the day with no departure time or no time zone", () => {
    const noon = new Date(2026, 11, 24, 12).getTime();
    const left = (from: string, date: string, schedDep: string | null) => hasLeft({ from, date, schedDep }, reference.airports, noon);
    expect([left("SFO", "2026-12-24", null), left("SFO", "2026-12-25", null)]).toEqual([true, false]);
    expect([left("ZZZ", "2026-12-24", "23:55"), left("ZZZ", "2026-12-25", "00:05")]).toEqual([true, false]);
  });

  it("holds a flight out of the totals until it leaves", () => {
    const tonight = makeFlight({ date: "2026-12-24", from: "SFO", to: "JFK", schedDep: "23:55" });
    expect(computeStats([tonight], reference, Date.parse("2026-12-24T18:00:00Z"))).toMatchObject({ taken: [], miles: 0, upcoming: [tonight] });
    expect(computeStats([tonight], reference, Date.parse("2026-12-25T07:55:00Z"))).toMatchObject({ taken: [{ flight: tonight }], upcoming: [] });
  });
});

describe("computeStats", () => {
  const now = Date.parse("2026-12-21T20:00:00Z");
  const flights = [
    fromRecord(record(), { name: "Boeing 737-900", built: 2012 }),
    fromRecord(record({ date: "2026-10-09", from: "JFK", to: "SFO", number: 200, arrDelay: -15, cause: null }), { name: "Boeing 737-900", built: 2012 }),
    fromRecord(record({ date: "2026-10-12", status: "cancelled", arrDelay: null, depDelay: null, tail: null }), null),
    fromRecord(record({ date: "2026-10-13", status: "diverted", divertedTo: "ORD", arrDelay: 240 }), null),
    makeFlight({ date: "2027-01-02", from: "SFO", to: "HND" }),
  ];
  const stats = computeStats(flights, reference, now);

  it("leaves cancelled and future flights out of the totals", () => {
    expect(stats.taken).toHaveLength(3);
    expect(stats.cancelled).toHaveLength(1);
    expect(stats.upcoming.map((f) => f.to)).toEqual(["HND"]);
    expect(stats.countries).toEqual([{ key: "US", label: "United States", count: 7 }]);
  });
  it("follows a diverted flight to the airports it touched", () => {
    const visits = (arrDelay: number | null) => {
      const flight = fromRecord(record({ status: "diverted", divertedTo: "ORD", arrDelay }), null);
      const { airports, miles } = computeStats([flight], reference, now);
      return { codes: airports.map((a) => a.key).sort(), miles };
    };
    const [went, stayed] = [visits(240), visits(null)];
    expect(went.codes).toEqual(["JFK", "ORD", "SFO"]);
    expect(stayed.codes).toEqual(["ORD", "SFO"]);
    expect(went.miles).toBeGreaterThan(stayed.miles);
  });
  it("counts both directions as one route and a diversion at the airport it reached", () => {
    expect(stats.routes).toEqual([{ key: "JFK-SFO", label: "JFK and SFO", count: 3 }]);
    expect(stats.airports.find((a) => a.key === "ORD")?.count).toBe(1);
  });
  it("judges lateness on flights that reached their destination", () => {
    expect(stats.arrivals).toMatchObject({ known: 2, late: 1, lateMinutes: 20, median: -15 });
    expect(stats.worst?.arrDelay).toBe(20);
    expect(stats.best?.arrDelay).toBe(-15);
    expect(stats.repeatTails[0]).toMatchObject({ key: "N12345", count: 3 });
    expect(stats.oldestPlane?.age).toBe(14);
  });
  it("handles an empty log", () => {
    expect(computeStats([], reference, now)).toMatchObject({ miles: 0, minutes: 0, worst: null, longest: null, years: [] });
  });
  it("describes delays in words", () => {
    expect([describeDelay(75), describeDelay(-4), describeDelay(0), describeDelay(null)]).toEqual(["1 h 15 min late", "4 min early", "On time", "No arrival time"]);
  });
  it.each([
    [-4, "nine in ten were at least 4 min early"], [0, "nine in ten were on time or early"],
    [1, "one in ten was more than 1 min late"], [45, "one in ten was more than 45 min late"],
  ])("says what the slowest arrivals were like at %i", (p90, words) => {
    expect(describeSlowest(p90)).toBe(words);
  });
});

describe("imports", () => {
  const flightyHeader =
    "Date,Airline,Flight,From,To,Dep Terminal,Dep Gate,Arr Terminal,Arr Gate,Canceled,Diverted To,Gate Departure (Scheduled),Gate Departure (Actual),Take off (Scheduled),Take off (Actual),Landing (Scheduled),Landing (Actual),Gate Arrival (Scheduled),Gate Arrival (Actual),Aircraft Type Name,Tail Number,PNR,Seat,Seat Type,Cabin Class,Flight Reason,Notes";

  it("reads a Flighty export", () => {
    const result = importCsv(
      `\uFEFF${flightyHeader}\n` +
        `2025-01-01,SAS,501,CPH,LHR,3,B7,,,false,,2025-01-01T10:00,2025-01-01T10:12,,,,,2025-01-01T11:05,2025-01-01T11:01,Airbus A320neo,SE-ROH,ABC123,14A,WINDOW,ECONOMY,LEISURE,"First trip,\nwith a line break"\n` +
        `2024-05-02,UAL,1741,SFO,JFK,,,,,true,,2024-05-02T08:00,,,,,,2024-05-02T16:35,,,,,,,,,\n` +
        `2024-05-03,UAL,9,SFO,QQQ,,,,,false,,2024-05-03T08:00,,,,,,,,,,,,,,,\n`,
      reference,
    );
    expect(result?.format).toBe("Flighty");
    expect(result?.flights).toHaveLength(2);
    expect(result?.flights[0]).toMatchObject({
      date: "2025-01-01", carrier: "SK", number: 501, schedDep: "10:00", schedArr: "11:05", depDelay: 12, arrDelay: -4,
      tail: "SE-ROH", seat: "14A", cabin: "Economy", reason: "Leisure", notes: "First trip,\nwith a line break", status: "flown",
    });
    expect(result?.flights[1].status).toBe("cancelled");
    expect(result?.skipped).toEqual(["Row 4 names an airport I don't know (QQQ)."]);
  });

  it("reads a Flightradar24 export", () => {
    const result = importCsv(
      "Date,Flight number,From,To,Dep time,Arr time,Duration,Airline,Aircraft,Registration,Seat number,Seat type,Flight class,Flight reason,Note,Dep_id,Arr_id,Airline_id,Aircraft_id\n" +
        '2023-07-04,UA1741,"San Francisco / San Francisco International (SFO/KSFO)","New York / John F. Kennedy (JFK/KJFK)",08:00:00,16:35:00,05:35:00,"United Airlines (UA/UAL)","Boeing 737-900 (B739)",N12345,12A,1,1,1,,1,2,3,4\n' +
        '2019,UA1,"San Francisco (SFO/KSFO)","New York (JFK/KJFK)",,,00:00:00,"United Airlines (UA/UAL)", (),,,,,,,1,2,3,4\n',
      reference,
    );
    expect(result?.format).toBe("Flightradar24");
    expect(result?.flights).toEqual([expect.objectContaining({ date: "2023-07-04", from: "SFO", to: "JFK", carrier: "UA", number: 1741, schedMinutes: 335, aircraft: "Boeing 737-900", cabin: "Economy", reason: "Leisure" })]);
    expect(result?.skipped).toEqual(["Row 3 has no full date."]);
  });

  it.each([
    ["UA", null], ["B6", null], ["", 7], ["", 42], ["", 1741],
  ] as const)("preserves a partial flight identifier (%s, %p) through export and reimport", (carrier, number) => {
    const saved = makeFlight({ date: "2026-06-01", from: "SFO", to: "JFK", carrier, number });
    const imported = importCsv(exportCsv([saved]), reference)!;
    expect(imported.flights).toEqual([saved]);
    expect(mergeFlights([saved], imported.flights).added).toBe(0);
  });

  it("uses independent runway and gate times across midnight and withholds a diversion's arrival delay", () => {
    const result = importCsv([
      "Airline,Flight,From,To,Take off scheduled,Take off actual,Gate arrival scheduled,Gate arrival actual,Diverted to",
      "UA,23,SFO,JFK,2026-12-31 23:55,2027-01-01 00:05,2027-01-01 08:30,2027-01-01 08:23,",
      "UA,24,SFO,JFK,2026-12-30 23:55,,2026-12-31 08:30,2026-12-31 07:30,ORD",
    ].join("\r\n"), reference);
    expect(result?.flights).toMatchObject([
      { date: "2026-12-31", schedDep: "23:55", schedArr: "08:30", depDelay: 10, arrDelay: -7 },
      { status: "diverted", divertedTo: "ORD", depDelay: null, arrDelay: null },
    ]);
  });

  it("reports unreadable dates and unknown airports without discarding valid neighboring rows", () => {
    const result = importCsv([
      "Date,From,To,Flight,Scheduled minutes,Source",
      "2024-02-29,SFO,JFK,UA7,330,dot",
      "2025-02-29,JFK,SFO,UA8,315,dot",
      "2025-03-01,ZZZ,QQQ,UA9,315,dot",
      "2025-03-02,SFO,JFK,UA10,invalid,other",
    ].join("\n"), reference);
    expect(result?.flights).toMatchObject([
      { date: "2024-02-29", source: "dot", schedMinutes: 330 },
      { date: "2025-03-02", source: "import", schedMinutes: null },
    ]);
    expect(result?.skipped).toEqual([
      "Row 3 has no date I can read.",
      "Row 4 names an airport I don't know (ZZZ, QQQ).",
    ]);
  });

  it("uses the airline field when Flightradar24 has no flight number and preserves an unknown aircraft name", () => {
    const result = importCsv([
      "Date,Flight number,From,To,Dep time,Airline,Aircraft,Flight class,Flight reason",
      "2025-03-04,,JFK,SFO,19:40,United (UA/UAL),Example aircraft (ZZZZ),4,2",
      "2025-04,,JFK,SFO,19:40,United (UA/UAL),,,",
    ].join("\n"), reference);
    expect(result?.flights).toMatchObject([{
      carrier: "UA", number: null, aircraft: "Example aircraft", cabin: "Premium economy", reason: "Business",
    }]);
    expect(result?.skipped).toEqual(["Row 3 has no full date."]);
  });

  it("imports the required tracker columns even when optional text and the flight code are absent", () => {
    const result = importCsv("From,To,Date,Scheduled minutes\nSFO,ORD,2026-03-12,240", reference);
    expect(result?.flights).toEqual([makeFlight({
      from: "SFO", to: "ORD", date: "2026-03-12", schedMinutes: 240, source: "import",
    })]);
  });

  it("does not turn an invalid zero flight number into a carrier", () => {
    const result = importCsv("Date,Flight,From,To,Scheduled minutes\n2026-03-12,00,SFO,ORD,240", reference);
    expect(result?.flights).toMatchObject([{ carrier: "", number: null, id: "2026-03-12__SFO_ORD" }]);
  });

  it("round-trips its own export", () => {
    const log = [
      { ...fromRecord(record({ status: "diverted", divertedTo: "ORD" }), { name: "Boeing 737-900", built: 2012 }), seat: "12A", notes: 'Said "hello", twice\nand left' },
      makeFlight({ date: "2020-01-01", from: "HND", to: "SFO" }),
    ];
    expect(importCsv(exportCsv(log), reference)).toEqual({ format: "Flight Tracker", flights: log, skipped: [] });
  });

  it("exports no formula cells and still reads them back unchanged", () => {
    const notes = [
      '=HYPERLINK("https://example.com","x")', "'=already quoted", "''-twice", '"=in quotes"', '"Great" flight', "- window seat",
      "+1 415 555 0100", "Fine;=1+1;x", 'Fine;"=1+1', "Line one\n=1+1\r\n@x", "Tab\t=1+1", "; =1+1", "＝1+1", "It's fine; 'really'",
    ];
    const log = notes.map((note, i) => ({
      ...fromRecord(record({ number: i + 1, operator: "=OP", tail: "@N1" }), { name: "-Boeing;=1", built: 2012 }),
      seat: "+12A", cabin: "=Economy", reason: "-Leisure", notes: note,
    }));
    const csv = exportCsv(log);

    expect(formulaCells(csv)).toEqual([]);
    // The departure delay is a number and stays one.
    expect(csv).toContain(",335,-3,20,weather,");
    expect(importCsv(csv, reference)).toEqual({ format: "Flight Tracker", flights: log, skipped: [] });
  });

  it("keeps an apostrophe another app's export really has", () => {
    const flighty = importCsv(`${flightyHeader}\n2025-01-01,SAS,501,CPH,LHR,,,,,false,,,,,,,,,,,,,,,,,'=1+1\n`, reference);
    expect(flighty?.flights[0].notes).toBe("'=1+1");
    const radar = importCsv("Date,Flight number,From,To,Dep time,Airline,Note\n2023-07-04,UA1741,SFO,JFK,08:00:00,UA,'=1+1\n", reference);
    expect(radar?.flights[0].notes).toBe("'=1+1");
  });

  it("refuses a file that is none of these", () => {
    expect(importCsv("a,b\n1,2", reference)).toBeNull();
    expect(importCsv("", reference)).toBeNull();
  });
});

describe("live conditions in words", () => {
  it("reads weather codes and falls back to the cloud cover", () => {
    expect(describeSky("-TSRA BR", "BKN")).toBe("light thunderstorms and rain, mist");
    expect(describeSky("+FZRA VCSH", "OVC")).toBe("heavy freezing rain");
    expect(describeSky(null, "FEW")).toBe("a few clouds");
    expect(describeSky(undefined, undefined)).toBe("");
  });

  it("writes one sentence for each FAA event and ignores a closure to private planes", () => {
    expect(describeEvents({ groundDelay: { impactingCondition: "SNOW OR ICE", avgDelay: 112 }, freeForm: { text: "GA only" } }))
      .toEqual(["Ground delay program because of snow or ice, averaging 112 minutes for arriving flights."]);
    expect(describeEvents({ groundStop: null, departureDelay: { reason: "", averageDelay: null } })).toEqual(["Departures are delayed."]);
    expect(describeEvents(undefined)).toEqual([]);
  });

  it("prints the cause without the FAA's codes", () => {
    expect(describeEvents({ arrivalDelay: { reason: "ZDC / WX:Wind", averageDelay: "75" } })).toEqual(["Arrivals are delayed 75 minutes on average because of wind."]);
    expect(describeEvents({ departureDelay: { reason: "TM Initiatives:ESP:VOL", averageDelay: null } })).toEqual(["Departures are delayed because of traffic volume."]);
  });
});
