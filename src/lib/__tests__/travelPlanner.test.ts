import {
  MAX_ITINERARY_DAYS,
  calculateTripSummary,
  createActivity,
  findActivityOverlaps,
  formatActivityTimeRange,
  getDayKeysBetween,
  getDefaultActivityDate,
  parseTrips,
} from "@/lib/travelPlanner";
import type { Trip, TripActivity } from "@/types/travel";

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    name: "Lisbon long weekend",
    destination: "Lisbon, Portugal",
    startDate: "2026-06-12",
    endDate: "2026-06-14",
    notes: "",
    budget: 0,
    activities: [],
    journal: [],
    ...overrides,
  };
}

function makeActivity(overrides: Partial<TripActivity> = {}): TripActivity {
  return {
    id: `act-${Math.random().toString(36).slice(2, 8)}`,
    date: "2026-06-12",
    time: "",
    endTime: "",
    title: "Stop",
    location: "",
    category: "activity",
    notes: "",
    completed: false,
    ...overrides,
  };
}

describe("parseTrips", () => {
  it.each([
    ["2025-02-29", "2025-03-01", "2025-03-01"],
    ["2024-02-29", "2024-02-30", "2024-02-29"],
    ["2026-12-31", "2026-01-01", "2026-12-31"],
  ])("repairs the stored range %s to %s into one real itinerary day", (startDate, endDate, expected) => {
    const [trip] = parseTrips(JSON.stringify([makeTrip({ startDate, endDate })]));
    expect(trip).toMatchObject({ id: "trip-1", startDate: expected, endDate: expected });
    expect(calculateTripSummary(trip, expected).dayBuckets.map((day) => day.date)).toEqual([expected]);
  });

  it("repairs impossible calendar dates while keeping the stop and journal text", () => {
    jest.useFakeTimers({ now: new Date(2026, 5, 13, 12) });
    try {
      const [trip] = parseTrips(JSON.stringify([{
        ...makeTrip(),
        activities: [null, { id: "a", date: "2026-06-31", title: "Museum", category: "unknown" }],
        journal: [false, { id: "b", date: "2026-13-01", body: "Lunch by the river", mood: 42 }],
      }]));
      expect(trip.activities).toMatchObject([{ id: "a", date: "2026-06-13", title: "Museum", category: "other" }]);
      expect(trip.journal).toMatchObject([{ id: "b", date: "2026-06-13", body: "Lunch by the river", mood: "neutral" }]);
    } finally {
      jest.useRealTimers();
    }
  });

  it("repairs a trip with a cleared start date instead of deleting it", () => {
    const stored = [
      {
        ...makeTrip(),
        startDate: "",
        activities: [makeActivity({ id: "act-1" })],
        journal: [
          { id: "jrn-1", date: "2026-06-12", title: "Day one", body: "Great", mood: "good" },
        ],
      },
    ];

    const trips = parseTrips(JSON.stringify(stored));

    expect(trips).toHaveLength(1);
    expect(trips[0].startDate).toBe("2026-06-14");
    expect(trips[0].endDate).toBe("2026-06-14");
    expect(trips[0].activities).toHaveLength(1);
    expect(trips[0].journal).toHaveLength(1);
  });

  it("repairs activities and journal entries with malformed dates instead of dropping them", () => {
    const stored = [
      {
        ...makeTrip(),
        activities: [makeActivity({ id: "act-1", date: "not-a-date" })],
        journal: [{ id: "jrn-1", date: "", title: "Kept", body: "", mood: "neutral" }],
      },
    ];

    const trips = parseTrips(JSON.stringify(stored));

    expect(trips[0].activities).toHaveLength(1);
    expect(trips[0].activities[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(trips[0].journal).toHaveLength(1);
    expect(trips[0].journal[0].title).toBe("Kept");
  });

  it("blanks a stored time no clock can show and keeps the stop", () => {
    const stored = [{ ...makeTrip(), activities: [makeActivity({ id: "act-1", time: "25:99" })] }];
    const [trip] = parseTrips(JSON.stringify(stored));
    expect(trip.activities).toHaveLength(1);
    expect(trip.activities[0].time).toBe("");
    const valid = [{ ...makeTrip(), activities: [makeActivity({ id: "act-1", time: "23:59" })] }];
    expect(parseTrips(JSON.stringify(valid))[0].activities[0].time).toBe("23:59");
  });

  it("falls back to a placeholder name when the stored name is blank", () => {
    const trips = parseTrips(JSON.stringify([{ ...makeTrip(), name: "   " }]));
    expect(trips[0].name).toBe("Untitled trip");
  });

  it("keeps trailing whitespace out of stored fields without losing the words", () => {
    const trips = parseTrips(JSON.stringify([{ ...makeTrip(), name: " Lisbon long weekend " }]));
    expect(trips[0].name).toBe("Lisbon long weekend");
  });
});

describe("findActivityOverlaps", () => {
  it("does not flag stops that merely touch", () => {
    const overlaps = findActivityOverlaps([
      makeActivity({ id: "a", time: "08:00", endTime: "09:00" }),
      makeActivity({ id: "b", time: "09:00", endTime: "10:00" }),
    ]);
    expect(overlaps.ids.size).toBe(0);
    expect(overlaps.pairCount).toBe(0);
  });

  it("flags overlapping windows and counts each pair once", () => {
    const overlaps = findActivityOverlaps([
      makeActivity({ id: "a", time: "09:00", endTime: "11:00" }),
      makeActivity({ id: "b", time: "10:00", endTime: "12:00" }),
    ]);
    expect(overlaps.ids).toEqual(new Set(["a", "b"]));
    expect(overlaps.pairCount).toBe(1);
  });

  it("flags a start-only stop scheduled across another window regardless of title order", () => {
    const point = makeActivity({ id: "point", title: "Brunch", time: "09:00" });
    const window = makeActivity({ id: "window", title: "Tour", time: "09:00", endTime: "10:00" });

    expect(findActivityOverlaps([point, window]).ids).toEqual(new Set(["point", "window"]));
    // Renaming (and therefore reordering) the stops must not change the answer.
    const renamedPoint = { ...point, title: "Zoo brunch" };
    expect(findActivityOverlaps([window, renamedPoint]).ids).toEqual(
      new Set(["point", "window"])
    );
  });

  it("does not flag a start-only stop that begins when another window ends", () => {
    const overlaps = findActivityOverlaps([
      makeActivity({ id: "a", time: "08:00", endTime: "09:00" }),
      makeActivity({ id: "b", time: "09:00" }),
    ]);
    expect(overlaps.ids.size).toBe(0);
  });

  it("flags two start-only stops at the same minute", () => {
    const overlaps = findActivityOverlaps([
      makeActivity({ id: "a", time: "09:00" }),
      makeActivity({ id: "b", time: "09:00" }),
    ]);
    expect(overlaps.ids).toEqual(new Set(["a", "b"]));
  });

  it("ignores stops on different days and stops without times", () => {
    const overlaps = findActivityOverlaps([
      makeActivity({ id: "a", date: "2026-06-12", time: "09:00", endTime: "10:00" }),
      makeActivity({ id: "b", date: "2026-06-13", time: "09:00", endTime: "10:00" }),
      makeActivity({ id: "c", date: "2026-06-12" }),
    ]);
    expect(overlaps.ids.size).toBe(0);
  });
});

describe("calculateTripSummary", () => {
  it.each([
    ["2026-06-10", "planned", 2, 0, "2026-06-12"],
    ["2026-06-12", "active", 0, 1, "2026-06-12"],
    ["2026-06-13", "active", 0, 2, "2026-06-13"],
    ["2026-06-14", "active", 0, 3, "2026-06-14"],
    ["2026-06-15", "completed", 0, 3, "2026-06-14"],
  ] as const)("counts inclusive days and suggests an in-range stop on %s", (today, status, daysUntilStart, daysElapsed, date) => {
    const trip = makeTrip();
    expect(calculateTripSummary(trip, today)).toMatchObject({ status, daysUntilStart, daysElapsed, daysTotal: 3 });
    expect(getDefaultActivityDate(trip, today)).toBe(date);
  });

  it("orders timed stops first and assigns conflicts and completion counts to the right day", () => {
    const trip = makeTrip({ activities: [
      makeActivity({ id: "z", title: "Zoo" }),
      makeActivity({ id: "b", time: "10:00", endTime: "11:00", completed: true }),
      makeActivity({ id: "c", date: "2026-06-14", time: "10:00", completed: true }),
      makeActivity({ id: "a", time: "09:30", endTime: "10:30" }),
      makeActivity({ id: "m", title: "Museum" }),
    ] });
    const summary = calculateTripSummary(trip, "2026-06-12");
    expect(summary).toMatchObject({ activitiesTotal: 5, activitiesCompleted: 2 });
    expect(summary.dayBuckets.map(({ date, activities, completed, conflictIds }) => [
      date, activities.map((activity) => activity.id), completed, conflictIds,
    ])).toEqual([
      ["2026-06-12", ["a", "b", "m", "z"], 1, ["a", "b"]],
      ["2026-06-13", [], 0, []],
      ["2026-06-14", ["c"], 1, []],
    ]);
    expect(trip.activities.map(({ id }) => id)).toEqual(["z", "b", "c", "a", "m"]);
  });

  it("caps the rendered itinerary for absurd date spans and flags the truncation", () => {
    const trip = makeTrip({ startDate: "2026-06-12", endDate: "2126-06-12" });
    const summary = calculateTripSummary(trip, "2026-06-12");
    expect(summary.dayBuckets.length).toBeLessThanOrEqual(MAX_ITINERARY_DAYS);
    expect(summary.itineraryTruncated).toBe(true);
  });

  it("does not flag normal trips as truncated", () => {
    const summary = calculateTripSummary(makeTrip(), "2026-06-12");
    expect(summary.dayBuckets).toHaveLength(3);
    expect(summary.itineraryTruncated).toBe(false);
  });
});

describe("getDayKeysBetween", () => {
  it.each([
    ["2024-02-28", "2024-03-01", ["2024-02-28", "2024-02-29", "2024-03-01"]],
    ["2026-03-07", "2026-03-09", ["2026-03-07", "2026-03-08", "2026-03-09"]],
    ["2026-10-31", "2026-11-02", ["2026-10-31", "2026-11-01", "2026-11-02"]],
    ["2026-04-31", "2026-05-01", []],
    ["2026-10-02", "2026-10-01", []],
  ] as const)("enumerates local days from %s through %s", (start, end, expected) => {
    expect(getDayKeysBetween(start, end)).toEqual(expected);
  });

  it("caps at MAX_ITINERARY_DAYS", () => {
    const keys = getDayKeysBetween("2026-01-01", "2126-01-01");
    expect(keys).toHaveLength(MAX_ITINERARY_DAYS);
  });
});

describe("createActivity", () => {
  it("drops an end time that is not after the start", () => {
    const activity = createActivity({
      date: "2026-06-12",
      time: "22:00",
      endTime: "00:30",
      title: "Late train",
      location: "",
      category: "transit",
      notes: "",
    });
    expect(activity.endTime).toBe("");
  });
});

describe("formatActivityTimeRange", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("prints a stop's stored time on the day the clocks spring forward", () => {
    // In a zone that skips 2 AM on this day, a time built on today's date reads an hour late.
    jest.useFakeTimers({ now: new Date(2026, 2, 8, 12) });
    expect(formatActivityTimeRange("02:30", "")).toBe("2:30 AM");
  });
});
