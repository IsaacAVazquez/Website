import type { WineEntry } from "@/types/wine";
import {
  applyWineDraft,
  calculateWineSummary,
  createWineEntry,
  DEFAULT_WINE_FILTERS,
  filterAndSortWines,
  getTodayIsoDate,
  parseWineEntries,
} from "../wineCellar";

const now = new Date(2026, 5, 8, 12);

const entries: WineEntry[] = [
  {
    id: "wine-1",
    name: "Barolo",
    producer: "Producer A",
    vintage: 2019,
    region: "Piedmont",
    varietal: "Nebbiolo",
    type: "red",
    price: 70,
    rating: 4.5,
    notes: "Cherry and tar.",
    tastedOn: "2026-06-01",
    createdAt: "2026-06-01T12:00:00.000Z",
  },
  {
    id: "wine-2",
    name: "Chablis",
    producer: "Producer B",
    vintage: 2021,
    region: "Burgundy",
    varietal: "Chardonnay",
    type: "white",
    price: 42.5,
    rating: 4,
    notes: "Lemon and stone.",
    tastedOn: "2026-06-07",
    createdAt: "2026-06-07T12:00:00.000Z",
  },
];

describe("wineCellar", () => {
  it("formats today in local ISO date form", () => {
    expect(getTodayIsoDate(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("creates and updates sanitized wine entries", () => {
    const entry = createWineEntry(
      {
        name: "  Rioja  ",
        producer: "  Lopez  ",
        vintage: 1799,
        region: "  Rioja  ",
        varietal: " Tempranillo ",
        type: "red",
        price: -4,
        rating: 4.74,
        notes: "x".repeat(1100),
        tastedOn: "bad-date",
      },
      now
    );

    expect(entry).toMatchObject({
      name: "Rioja",
      producer: "Lopez",
      vintage: null,
      region: "Rioja",
      varietal: "Tempranillo",
      type: "red",
      price: null,
      rating: 4.5,
      tastedOn: "2026-06-08",
      createdAt: now.toISOString(),
    });
    expect(entry.notes).toHaveLength(1000);

    expect(
      applyWineDraft(entry, {
        name: " Albarino ",
        producer: "",
        vintage: 2020,
        region: "Rias Baixas",
        varietal: "Albarino",
        type: "white",
        price: "22.129" as unknown as number,
        rating: 5.1,
        notes: "salt",
        tastedOn: "2026-05-01",
      })
    ).toMatchObject({
      name: "Albarino",
      vintage: 2020,
      type: "white",
      price: 22.13,
      rating: 5,
      tastedOn: "2026-05-01",
    });
  });

  it("parses only valid stored entries", () => {
    const parsed = parseWineEntries(
      JSON.stringify([
        entries[0],
        { name: "", type: "red" },
        { name: "Broken", type: "blue" },
      ])
    );

    expect(parsed).toHaveLength(1);
  });

  it("summarizes, filters, and sorts wines", () => {
    const summary = calculateWineSummary(entries);

    expect(summary.averageRating).toBe(4.25);
    expect(summary.typeBreakdown.map(({ type, count }) => [type, count])).toEqual([
      ["red", 1],
      ["white", 1],
    ]);

    expect(
      filterAndSortWines(entries, {
        search: "stone",
        type: "all",
        minRating: 0,
        sort: "name",
        sortDirection: "asc",
      }).map((entry) => entry.id)
    ).toEqual(["wine-2"]);

    expect(
      filterAndSortWines(entries, {
        search: "",
        type: "all",
        minRating: 4,
        sort: "price",
        sortDirection: "desc",
      }).map((entry) => entry.id)
    ).toEqual(["wine-1", "wine-2"]);
  });
});

describe("restoring wine entries", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([null, "{", "{}", "null"])("treats unavailable or malformed storage %p as empty", (raw) => {
    expect(parseWineEntries(raw)).toEqual([]);
  });

  it("keeps the tasting when optional stored fields are unusable", () => {
    const parsed = parseWineEntries(JSON.stringify([
      null, { type: "red", name: false },
      {
        name: "  Rioja  ", type: "red", price: "", vintage: "unknown", rating: "NaN",
        producer: 4, notes: {}, tastedOn: "2025-02-29", createdAt: "bad timestamp",
      },
    ]));
    expect(parsed).toEqual([{
      id: expect.stringMatching(/^wine-/), name: "Rioja", type: "red", price: null, vintage: null,
      producer: "", region: "", varietal: "", notes: "", rating: 0.5,
      tastedOn: "2026-06-08", createdAt: now.toISOString(),
    }]);
  });

  it("preserves leap day, normalizes timestamps and distinguishes a zero price from a missing price", () => {
    const [wine] = parseWineEntries(JSON.stringify([{
      ...entries[0], price: "0", vintage: "1800", rating: "4.75",
      tastedOn: "2024-02-29", createdAt: "2024-02-29T23:45:00-05:00",
    }]));
    expect(wine).toMatchObject({
      price: 0, vintage: 1800, rating: 5, tastedOn: "2024-02-29", createdAt: "2024-03-01T04:45:00.000Z",
    });
  });

  it("keeps the original date on a bad edit and uses today for a bad new date", () => {
    const draft = { ...entries[0], tastedOn: "2026-04-31", notes: "Updated" };
    expect(applyWineDraft(entries[0], draft)).toEqual({ ...entries[0], notes: "Updated" });
    expect(createWineEntry(draft, now).tastedOn).toBe("2026-06-08");
  });
});

describe("wine lists", () => {
  const cellar = [
    ...entries,
    { ...entries[0], id: "wine-3", name: "Amarone", price: null, tastedOn: "2026-06-07", createdAt: "2026-06-07T13:00:00.000Z" },
    { ...entries[1], id: "wine-4", name: "Sancerre", price: 70, rating: 3, tastedOn: "2026-06-04" },
  ];

  it.each([
    ["rating", "asc", ["wine-4", "wine-2", "wine-3", "wine-1"]],
    ["price", "desc", ["wine-4", "wine-1", "wine-2", "wine-3"]],
    ["tastedOn", "desc", ["wine-3", "wine-2", "wine-4", "wine-1"]],
    ["name", "asc", ["wine-3", "wine-1", "wine-2", "wine-4"]],
  ] as const)("orders by %s %s without reordering stored entries", (sort, sortDirection, expected) => {
    const sorted = filterAndSortWines(cellar, { ...DEFAULT_WINE_FILTERS, sort, sortDirection });
    expect(sorted.map(({ id }) => id)).toEqual(expected);
    expect(cellar.map(({ id }) => id)).toEqual(["wine-1", "wine-2", "wine-3", "wine-4"]);
  });

  it("combines trimmed producer search with type and an inclusive minimum rating", () => {
    expect(filterAndSortWines(cellar, {
      ...DEFAULT_WINE_FILTERS, search: "  PRODUCER b ", type: "white", minRating: 4,
    })).toEqual([entries[1]]);
  });

  it("weights each tasting equally and lists the most common type first", () => {
    expect(calculateWineSummary([cellar[0], cellar[1], cellar[3]])).toEqual({
      averageRating: 3.83,
      typeBreakdown: [
        { type: "white", count: 2, averageRating: 3.5 },
        { type: "red", count: 1, averageRating: 4.5 },
      ],
    });
    expect(calculateWineSummary([])).toEqual({ averageRating: 0, typeBreakdown: [] });
  });
});
