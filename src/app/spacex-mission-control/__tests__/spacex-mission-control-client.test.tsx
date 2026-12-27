import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { fireEvent, within } from "@testing-library/react";
import { SpaceXMissionControlClient } from "../spacex-mission-control-client";
import { DEFAULT_MISSION_CONTROL_STATE } from "../spacex-mission-control-state";
import type {
  MissionControlInitialData,
  MissionControlSummary,
  MissionControlSearchState,
  MissionLaunchCard,
  MissionLaunchDetail,
} from "@/types/spacex";

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let currentSearchParams = new URLSearchParams();
let documentVisibility: DocumentVisibilityState = "visible";

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
  }),
  useSearchParams: () => currentSearchParams,
}));

(
  globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT: boolean;
  }
).IS_REACT_ACT_ENVIRONMENT = true;
const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

const baseLinks = {
  webcast: "https://youtu.be/test",
  article: null,
  wikipedia: null,
  presskit: null,
};

const upcomingLaunch: MissionLaunchCard = {
  id: "6243aec2af52800c6e91925d",
  name: "USSF-44",
  flightNumber: 188,
  upcoming: true,
  success: null,
  details: null,
  dateUtc: "2026-05-01T12:00:00.000Z",
  datePrecision: "hour",
  tbd: false,
  net: false,
  rocketName: "Falcon Heavy",
  launchpadName: "KSC LC 39A",
  launchpadLocation: "Cape Canaveral, Florida",
  patchImage: "https://images.example.com/ussf44-patch.png",
  vehicleImage: "https://images.example.com/falcon-heavy.png",
  payloadCount: 1,
  coreCount: 3,
  hasExactTime: true,
  isStaleSchedule: false,
  links: baseLinks,
};

const impreciseLaunch: MissionLaunchCard = {
  ...upcomingLaunch,
  id: "62dd70d5202306255024d139",
  name: "Starlink Batch",
  dateUtc: "2026-06-01T00:00:00.000Z",
  datePrecision: "day",
  hasExactTime: false,
};

const patchFallbackLaunch: MissionLaunchCard = {
  ...upcomingLaunch,
  id: "5eb87d47ffd86e000604b389",
  name: "Patch Fallback Mission",
  vehicleImage: null,
  patchImage: "https://images.example.com/fallback-patch.png",
};

const launchWithoutPatch: MissionLaunchCard = {
  ...upcomingLaunch,
  id: "5eb87d47ffd86e000604b390",
  name: "Vehicle Only Mission",
  patchImage: null,
  vehicleImage: "https://images.example.com/falcon-heavy.png",
};

const pastLaunch: MissionLaunchCard = {
  ...upcomingLaunch,
  id: "5eb87d46ffd86e000604b388",
  name: "CCtCap Demo Mission 2",
  flightNumber: 94,
  upcoming: false,
  success: true,
  dateUtc: "2020-05-30T19:22:00.000Z",
  rocketName: "Falcon 9",
  coreCount: 1,
  patchImage: "https://images.example.com/ccrew-patch.png",
  vehicleImage: "https://images.example.com/falcon9-launch.png",
};

const summary: MissionControlSummary = {
  heroLaunch: upcomingLaunch,
  nextLaunch: upcomingLaunch,
  fallbackLaunch: pastLaunch,
  heroMode: "next",
  heroMessage: null,
  insights: [
    {
      id: "upcoming",
      label: "Upcoming queue",
      value: "4",
      description: "missions currently marked upcoming by the upstream API",
    },
  ],
  generatedAt: "2026-04-01T00:00:00.000Z",
};

const impreciseSummary: MissionControlSummary = {
  ...summary,
  heroLaunch: impreciseLaunch,
  nextLaunch: impreciseLaunch,
};

const refreshedUpcomingLaunch: MissionLaunchCard = {
  ...impreciseLaunch,
  id: "6243aec2af52800c6e91925e",
  name: "Starlink Group 10-58",
  flightNumber: 189,
  rocketName: "Falcon 9 Block 5",
  vehicleImage: "https://images.example.com/starlink-group-10-58.png",
};

const refreshedSummary: MissionControlSummary = {
  ...summary,
  heroLaunch: refreshedUpcomingLaunch,
  nextLaunch: refreshedUpcomingLaunch,
  generatedAt: "2026-04-01T00:02:00.000Z",
};

const detail: MissionLaunchDetail = {
  ...pastLaunch,
  links: {
    ...baseLinks,
    webcast: null,
  },
  details: "Crewed demo mission",
  staticFireDateUtc: null,
  window: 0,
  failures: [],
  rocket: {
    id: "5e9d0d95eda69973a809d1ec",
    name: "Falcon 9",
    type: "rocket",
    active: true,
    costPerLaunch: 50000000,
    successRatePct: 98,
    firstFlight: "2010-06-04",
    company: "SpaceX",
    description: "Reusable two-stage rocket.",
    wikipedia: "https://en.wikipedia.org/wiki/Falcon_9",
    heightMeters: 70,
    diameterMeters: 3.7,
    massKg: 549054,
    image: "https://images.example.com/falcon9-vehicle.png",
    flickrImages: [],
  },
  launchpad: {
    id: "5e9e4502f509094188566f88",
    name: "KSC LC 39A",
    fullName: "Kennedy Space Center Historic Launch Complex 39A",
    locality: "Cape Canaveral",
    region: "Florida",
    timezone: "America/New_York",
    status: "active",
    details: "Historic crew launch complex.",
    image: null,
  },
  crew: [],
  payloads: [],
  capsules: [],
  cores: [],
};

const detailWithoutImage: MissionLaunchDetail = {
  ...detail,
  vehicleImage: null,
  rocket: detail.rocket
    ? {
        ...detail.rocket,
        image: null,
      }
    : null,
};

const detailWithoutAnyImage: MissionLaunchDetail = {
  ...detailWithoutImage,
  patchImage: null,
};

const updatedDetail: MissionLaunchDetail = {
  ...detail,
  details: "Updated detail narrative from the live refresh.",
};

function createInitialData(
  overrides: Partial<MissionControlInitialData> = {}
): MissionControlInitialData {
  return {
    summary,
    summaryError: null,
    launches: [upcomingLaunch],
    launchesError: null,
    detail: null,
    detailError: null,
    tapeRecentLaunches: [],
    tapeUpcomingLaunches: [],
    launchDetails: {},
    cadence: null,
    ...overrides,
  };
}

function flushPromises() {
  return act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function queryMissionImage(container: ParentNode, testId: string): HTMLImageElement | null {
  return container.querySelector(`[data-testid="${testId}"] img`);
}

function queryMissionImageFrame(container: ParentNode, testId: string): HTMLElement | null {
  return container.querySelector(`[data-testid="${testId}"]`);
}

describe("SpaceXMissionControlClient", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    currentSearchParams = new URLSearchParams();
    documentVisibility = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => documentVisibility,
    });
    mockFetch.mockReset();
    mockPush.mockReset();
    mockReplace.mockReset();
    mockBack.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
    act(() => root.unmount());
    container.remove();
  });

  it("renders the hero and board from local API responses", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => summary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [upcomingLaunch] }),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(container.textContent).toContain("USSF-44");
    expect(container.textContent).toContain("Falcon Heavy");
    expect(container.querySelector("h1")?.textContent).toContain(
      "SpaceX Mission Control"
    );
    expect(container.textContent).toContain("Refresh data");
    expect(container.querySelector('[data-testid="mission-hero"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="mission-board"]')).not.toBeNull();
    // No launch is selected in this test, so the overlay drawer isn't mounted.
    expect(container.querySelector('[data-testid="mission-detail-panel"]')).toBeNull();
    expect(queryMissionImage(container, "mission-hero-visual")?.getAttribute("src")).toContain(
      "https://images.example.com/falcon-heavy.png"
    );
    expect(queryMissionImage(container, "mission-hero-visual")?.getAttribute("referrerpolicy")).toBe(
      "no-referrer"
    );
    // Mission cards render an original generated SVG patch emblem, not real
    // patch photography — no <img> element inside the card's patch tile.
    expect(
      queryMissionImage(container, "mission-board-visual-6243aec2af52800c6e91925d")
    ).toBeNull();
    expect(
      container.querySelector(
        '[data-testid="mission-board-visual-6243aec2af52800c6e91925d"] svg'
      )
    ).not.toBeNull();
  });

  it("leads with the masthead, then the tape, then the manifest, with the actions in the masthead", async () => {
    await act(async () => {
      root.render(
        <SpaceXMissionControlClient
          initialState={DEFAULT_MISSION_CONTROL_STATE}
          initialData={createInitialData()}
        />
      );
    });
    await flushPromises();

    // The quick-actions row above the old hero card is gone, since the masthead now opens the page.
    expect(container.querySelector('[data-testid="mission-quick-actions"]')).toBeNull();
    const masthead = container.querySelector('[data-testid="mission-hero"]') as HTMLElement;
    const tape = container.querySelector('[aria-label="Launch tape"]') as HTMLElement;
    const board = container.querySelector("#mission-manifest [data-testid='mission-board']") as HTMLElement;
    expect(masthead.compareDocumentPosition(tape) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tape.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // The four fleet figures fold into the masthead as one line of text.
    expect(container.querySelector('[aria-label="Mission control stat fascia"]')).toBeNull();

    // This snapshot carries no recovery records, so there is no Recovery tab.
    const tabs = Array.from(container.querySelectorAll('button[role="tab"]')).map((tab) => tab.textContent);
    expect(tabs).toEqual(["Manifest", "Vehicles"]);

    const vehicles = Array.from(container.querySelectorAll('button[role="tab"]')).find((tab) =>
      tab.textContent?.includes("Vehicles")
    ) as HTMLButtonElement;
    await act(async () => vehicles.click());
    expect(container.querySelector('[data-testid="mission-board"]')).toBeNull();

    const inspect = Array.from(masthead.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Inspect mission")
    ) as HTMLButtonElement;
    await act(async () => inspect.click());
    expect(mockPush).toHaveBeenLastCalledWith(
      `/spacex-mission-control?launch=${upcomingLaunch.id}`,
      { scroll: false }
    );
  });

  it("opens the vehicle comparison by keyboard and shows each named rocket once", async () => {
    const launchDetails = {
      first: detail,
      repeat: { ...detail, id: "repeat" },
      missing: { ...detail, id: "missing", rocket: null },
      other: {
        ...detail, id: "other",
        rocket: {
          ...detail.rocket!, name: "Test vehicle", active: false, type: null, company: null,
          description: null, heightMeters: 35, diameterMeters: null, massKg: null,
          successRatePct: 0, costPerLaunch: null, firstFlight: null,
        },
      },
    };
    await act(async () => root.render(
      <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} initialData={createInitialData({ launchDetails })} />
    ));
    const page = within(container);
    const manifest = page.getByRole("tab", { name: "Manifest" });
    fireEvent.keyDown(manifest, { key: "ArrowRight" });
    const vehicles = page.getByRole("tab", { name: "Vehicles" });
    expect(vehicles).toHaveFocus();
    const panel = within(page.getByRole("tabpanel", { name: "Vehicles" }));
    expect(panel.getAllByRole("article")).toHaveLength(2);
    expect(panel.getByRole("heading", { name: "Falcon 9" })).toBeVisible();
    expect(panel.getByText("549.054 t")).toBeVisible();
    expect(panel.getByText("Retired")).toBeVisible();
    expect(panel.getByText("Manufacturer unlisted")).toBeVisible();
    expect(panel.getByText("0%")).toBeVisible();
    expect(panel.getAllByText("Unavailable")).toHaveLength(4);
    const tall = panel.getByRole("img", { name: /Falcon 9 height silhouette, 70 meters/ });
    const short = panel.getByRole("img", { name: /Test vehicle height silhouette, 35 meters/ });
    expect(Number(tall.getAttribute("height"))).toBeGreaterThan(Number(short.getAttribute("height")));
    fireEvent.keyDown(vehicles, { key: "ArrowRight" });
    expect(manifest).toHaveFocus();
    expect(page.getByRole("tabpanel", { name: "Manifest" })).toBeVisible();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("retries just the missing summary after a malformed reply without losing the manifest", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => null })
      .mockResolvedValueOnce({ ok: true, json: async () => refreshedSummary });
    await act(async () => root.render(
      <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE}
        initialData={createInitialData({ summary: null, summaryError: "Summary unavailable" })} />
    ));
    const page = within(container);
    const retry = () => page.getByRole("button", { name: "Retry live data" });
    fireEvent.click(retry());
    await flushPromises();
    expect(page.getByTestId("mission-hero")).toHaveTextContent(/Check your connection/);
    expect(page.getByTestId("mission-board")).toHaveTextContent(upcomingLaunch.name);
    fireEvent.click(retry());
    await flushPromises();
    expect(page.getByTestId("mission-hero")).toHaveTextContent(refreshedUpcomingLaunch.name);
    expect(mockFetch.mock.calls.map(([url]) => url)).toEqual(["/api/spacex/summary", "/api/spacex/summary"]);
  });

  it("pauses polling while hidden, combines resume signals and still allows manual refresh", async () => {
    jest.useFakeTimers({ now: Date.parse("2026-04-30T12:00:00Z") });
    documentVisibility = "hidden";
    mockFetch.mockImplementation(async (url: string) => ({
      ok: true, json: async () => url.endsWith("/summary") ? summary : { launches: [upcomingLaunch] },
    }));
    await act(async () => root.render(
      <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} initialData={createInitialData()} />
    ));
    act(() => {
      jest.advanceTimersByTime(300_000);
      window.dispatchEvent(new Event("focus"));
    });
    expect(mockFetch).not.toHaveBeenCalled();
    documentVisibility = "visible";
    fireEvent(document, new Event("visibilitychange"));
    await flushPromises();
    fireEvent(window, new Event("focus"));
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    fireEvent.click(within(container).getByRole("button", { name: "Refresh data" }));
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it("keeps the newest summary if an earlier request fails after a manual refresh", async () => {
    let failOld!: (error: Error) => void;
    const pending = new Promise<never>((_, reject) => { failOld = reject; });
    mockFetch.mockImplementation(async (url: string) => ({
      ok: true, json: async () => url.endsWith("/summary") ? refreshedSummary : { launches: [refreshedUpcomingLaunch] },
    })).mockReturnValueOnce(pending);
    await act(async () => root.render(
      <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
    ));
    const page = within(container);
    expect(mockFetch.mock.calls[0][0]).toBe("/api/spacex/summary");
    fireEvent.click(page.getByRole("button", { name: "Refresh data" }));
    await flushPromises();
    expect(page.getByTestId("mission-hero")).toHaveTextContent(refreshedUpcomingLaunch.name);
    await act(async () => failOld(new Error("Old request failed")));
    expect(page.getByTestId("mission-hero")).toHaveTextContent(refreshedUpcomingLaunch.name);
    expect(container).not.toHaveTextContent(/Countdown timers are intentionally suppressed/);
  });

  it("renders server-hydrated summary, board, and detail data without mount-time browser fetches", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(Date.parse("2026-04-30T12:00:00.000Z"));

    const deepLinkedState: MissionControlSearchState = {
      status: "past",
      launch: pastLaunch.id,
      panel: "vehicle",
    };

    currentSearchParams = new URLSearchParams(
      "status=past&launch=5eb87d46ffd86e000604b388&panel=vehicle"
    );

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient
          initialState={deepLinkedState}
          initialData={createInitialData({
            launches: [pastLaunch],
            detail,
          })}
          renderedAtMs={Date.now()}
        />
      );
    });
    await flushPromises();

    expect(mockFetch).not.toHaveBeenCalled();
    expect(container.textContent).toContain("CCtCap Demo Mission 2");
    expect(container.textContent).toContain("T-1d 00h 00m 00s");
    expect(container.querySelector('[data-testid="mission-detail-panel"]')).not.toBeNull();
    expect(
      queryMissionImage(container, "mission-vehicle-photo")?.getAttribute("src")
    ).toContain("https://images.example.com/falcon9-launch.png");
  });

  it("keeps a deep-linked launch open when its detail loaded and the board's cards do not hold it", async () => {
    currentSearchParams = new URLSearchParams(`launch=${detail.id}`);

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient
          initialState={{ ...DEFAULT_MISSION_CONTROL_STATE, launch: detail.id }}
          initialData={createInitialData({ launches: [upcomingLaunch], detail })}
        />
      );
    });
    await flushPromises();

    expect(mockReplace).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="mission-detail-panel"]')).not.toBeNull();
  });

  it("says in its own words that a launch did not load, and asks for it again from the drawer", async () => {
    mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));
    currentSearchParams = new URLSearchParams(`launch=${detail.id}`);
    await act(async () => {
      root.render(
        // The page was opened on the plain board, so the launch pressed there is fetched here.
        <SpaceXMissionControlClient
          initialState={DEFAULT_MISSION_CONTROL_STATE}
          initialData={createInitialData({ launches: [upcomingLaunch] })}
        />
      );
    });
    await flushPromises();
    await flushPromises();
    const drawer = () => document.querySelector('[role="dialog"]') as HTMLElement;
    expect(drawer().textContent).toContain("The launch data didn’t load. Check your connection and try again.");

    mockFetch.mockImplementation((input: RequestInfo | URL) =>
      String(input).endsWith(`/api/spacex/launches/${detail.id}`)
        ? Promise.resolve({ ok: true, json: async () => detail })
        : new Promise(() => undefined)
    );
    const again = Array.from(drawer().querySelectorAll("button")).find((button) => button.textContent === "Try again");
    await act(async () => again?.click());
    await flushPromises();
    await flushPromises();
    expect(drawer().textContent).toContain(detail.name);
    expect(drawer().contains(document.activeElement)).toBe(true);
  });

  it("closes the drawer on Back and goes back over the entry it pushed when closed", async () => {
    mockFetch.mockImplementation(() => new Promise(() => undefined));
    const launchUrl = `/spacex-mission-control?launch=${upcomingLaunch.id}`;
    // The server page renders again for every pushed URL, so after the first
    // push its initialState names the open launch.
    const renderAt = async (search: string, launch: string | null) => {
      currentSearchParams = new URLSearchParams(search);
      await act(async () => {
        root.render(
          <SpaceXMissionControlClient
            initialState={{ ...DEFAULT_MISSION_CONTROL_STATE, launch }}
            initialData={createInitialData()}
          />
        );
      });
      await flushPromises();
    };
    const card = () => container.querySelector(`[data-testid="mission-card-${upcomingLaunch.id}"]`) as HTMLButtonElement;
    const drawer = () => document.querySelector('[role="dialog"]');

    await renderAt("", null);
    await act(async () => card().click());
    expect(mockPush).toHaveBeenLastCalledWith(launchUrl, { scroll: false });
    await renderAt(`launch=${upcomingLaunch.id}`, upcomingLaunch.id);
    expect(drawer()).not.toBeNull();

    // Back lands on the plain board, which stays plain.
    await renderAt("", upcomingLaunch.id);
    expect(drawer()).toBeNull();
    expect(mockReplace).not.toHaveBeenCalledWith(launchUrl, expect.anything());

    // Closing removes the entry opening pushed instead of pushing another.
    await act(async () => card().click());
    await renderAt(`launch=${upcomingLaunch.id}`, upcomingLaunch.id);
    const close = document.querySelector('[aria-label="Close mission detail"]') as HTMLButtonElement;
    await act(async () => close.click());
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledTimes(2);
  });

  it("falls back to mission patch art in the hero when no vehicle photo is available", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            ...summary,
            heroLaunch: patchFallbackLaunch,
            nextLaunch: patchFallbackLaunch,
          }),
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [patchFallbackLaunch] }),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(
      queryMissionImage(container, "mission-hero-visual")?.getAttribute("src")
    ).toContain("https://images.example.com/fallback-patch.png");
  });

  it("renders the same generated patch emblem on the board regardless of upstream patch art", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            ...summary,
            heroLaunch: launchWithoutPatch,
            nextLaunch: launchWithoutPatch,
          }),
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [launchWithoutPatch] }),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    // Board cards render an original generated SVG emblem seeded from the
    // launch id, independent of whether the upstream API returned patch
    // photography — no <img> is ever fetched for the card patch tile.
    expect(
      queryMissionImage(container, "mission-board-visual-5eb87d47ffd86e000604b390")
    ).toBeNull();
    expect(
      container.querySelector(
        '[data-testid="mission-board-visual-5eb87d47ffd86e000604b390"] svg'
      )
    ).not.toBeNull();
  });

  it("falls back to mission patch art when the hero image errors", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => summary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [upcomingLaunch] }),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    const heroImage = queryMissionImage(container, "mission-hero-visual");

    await act(async () => {
      heroImage?.dispatchEvent(new Event("error"));
    });
    await flushPromises();

    expect(queryMissionImage(container, "mission-hero-visual")?.getAttribute("src")).toContain(
      "https://images.example.com/ussf44-patch.png"
    );
  });

  it("refreshes the hero and board when newer launch data arrives on the live interval", async () => {
    jest.useFakeTimers();

    let summaryCalls = 0;
    let launchesCalls = 0;

    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        summaryCalls += 1;
        return Promise.resolve({
          ok: true,
          json: async () => (summaryCalls === 1 ? impreciseSummary : refreshedSummary),
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        launchesCalls += 1;
        return Promise.resolve({
          ok: true,
          json: async () => ({
            launches: launchesCalls === 1 ? [impreciseLaunch] : [refreshedUpcomingLaunch],
          }),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(container.querySelector('[data-testid="mission-hero"]')?.textContent).toContain(
      "Starlink Batch"
    );

    await act(async () => {
      jest.advanceTimersByTime(300_000);
    });
    await flushPromises();

    expect(container.querySelector('[data-testid="mission-hero"]')?.textContent).toContain(
      "Starlink Group 10-58"
    );
    expect(container.querySelector('[data-testid="mission-board"]')?.textContent).toContain(
      "Starlink Group 10-58"
    );
  });

  it("updates the URL and refetches when the board status changes", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => summary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [upcomingLaunch] }),
        });
      }

      if (url.includes("/api/spacex/launches?status=past")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [pastLaunch] }),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    await act(async () => {
      const button = Array.from(container.querySelectorAll("button[aria-pressed]")).find(
        (tab) => tab.textContent?.includes("Past")
      ) as HTMLButtonElement | undefined;
      button?.click();
    });

    expect(mockPush).toHaveBeenCalledWith("/spacex-mission-control?status=past", {
      scroll: false,
    });

    currentSearchParams = new URLSearchParams("status=past");
    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(container.textContent).toContain("CCtCap Demo Mission 2");
  });

  it("keeps the hero pinned to the global next mission when the board switches to past launches", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => summary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [upcomingLaunch] }),
        });
      }

      if (url.includes("/api/spacex/launches?status=past")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [pastLaunch] }),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    await act(async () => {
      const button = Array.from(container.querySelectorAll("button[aria-pressed]")).find(
        (tab) => tab.textContent?.includes("Past")
      ) as HTMLButtonElement | undefined;
      button?.click();
    });

    currentSearchParams = new URLSearchParams("status=past");
    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(container.querySelector('[data-testid="mission-hero"]')?.textContent).toContain(
      "USSF-44"
    );
    expect(container.querySelector('[data-testid="mission-hero"]')?.textContent).not.toContain(
      "CCtCap Demo Mission 2"
    );
    expect(container.querySelector('[data-testid="mission-board"]')?.textContent).toContain(
      "CCtCap Demo Mission 2"
    );
  });

  it("loads detail panels from the deep-linked launch id and shows empty-state fallbacks", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => summary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [upcomingLaunch] }),
        });
      }

      if (url.includes("/api/spacex/launches/5eb87d46ffd86e000604b388")) {
        return Promise.resolve({
          ok: true,
          json: async () => detail,
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    currentSearchParams = new URLSearchParams("launch=5eb87d46ffd86e000604b388&panel=payloads");

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(container.textContent).toContain("No payloads listed.");

    await act(async () => {
      const button = Array.from(container.querySelectorAll('button[role="tab"]')).find(
        (tab) => tab.textContent?.includes("Links")
      ) as HTMLButtonElement | undefined;
      button?.click();
    });

    // A tab replaces the drawer's entry, so Back still closes the drawer.
    expect(mockReplace).toHaveBeenCalledWith(
      "/spacex-mission-control?launch=5eb87d46ffd86e000604b388&panel=links",
      { scroll: false }
    );
    expect(mockPush).not.toHaveBeenCalled();

    currentSearchParams = new URLSearchParams(
      "launch=5eb87d46ffd86e000604b388&panel=links"
    );
    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(container.textContent).toContain("No external references are listed for this mission.");
  });

  it("refreshes the selected mission detail when a global live refresh is triggered", async () => {
    let detailCalls = 0;

    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => summary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [upcomingLaunch] }),
        });
      }

      if (url.includes("/api/spacex/launches/5eb87d46ffd86e000604b388")) {
        detailCalls += 1;
        return Promise.resolve({
          ok: true,
          json: async () => (detailCalls === 1 ? detail : updatedDetail),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    currentSearchParams = new URLSearchParams("launch=5eb87d46ffd86e000604b388");

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(container.textContent).toContain("Crewed demo mission");

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flushPromises();

    expect(container.textContent).toContain("Updated detail narrative from the live refresh.");
    expect(detailCalls).toBe(2);
  });

  it("renders a vehicle photo card in the vehicle panel when imagery is available", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => summary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [upcomingLaunch] }),
        });
      }

      if (url.includes("/api/spacex/launches/5eb87d46ffd86e000604b388")) {
        return Promise.resolve({
          ok: true,
          json: async () => detail,
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    currentSearchParams = new URLSearchParams("launch=5eb87d46ffd86e000604b388&panel=vehicle");

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(container.querySelector('[data-testid="mission-vehicle-photo"]')).not.toBeNull();
    expect(
      queryMissionImage(container, "mission-vehicle-photo")?.getAttribute("src")
    ).toContain("https://images.example.com/falcon9-launch.png");
  });

  it("renders a placeholder state when no vehicle imagery is available", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => summary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [upcomingLaunch] }),
        });
      }

      if (url.includes("/api/spacex/launches/5eb87d46ffd86e000604b388")) {
        return Promise.resolve({
          ok: true,
          json: async () => detailWithoutAnyImage,
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    currentSearchParams = new URLSearchParams("launch=5eb87d46ffd86e000604b388&panel=vehicle");

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(queryMissionImageFrame(container, "mission-vehicle-photo")).not.toBeNull();
    expect(queryMissionImageFrame(container, "mission-vehicle-photo")?.getAttribute("data-image-state")).toBe(
      "placeholder"
    );
    expect(queryMissionImage(container, "mission-vehicle-photo")).toBeNull();
    expect(container.textContent).toContain("Reusable two-stage rocket.");
  });

  it("uses source-agnostic degraded-state copy when a background refresh partially fails", async () => {
    let detailCalls = 0;

    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => summary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [upcomingLaunch] }),
        });
      }

      if (url.includes("/api/spacex/launches/5eb87d46ffd86e000604b388")) {
        detailCalls += 1;

        if (detailCalls === 1) {
          return Promise.resolve({
            ok: true,
            json: async () => detail,
          });
        }

        return Promise.reject(new Error("Launch detail timed out"));
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    currentSearchParams = new URLSearchParams("launch=5eb87d46ffd86e000604b388");

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await flushPromises();

    expect(container.textContent).toContain(
      "Countdown timers are intentionally suppressed"
    );
    expect(container.textContent).not.toContain("April 1, 2026");
    expect(container.textContent).not.toContain("outdated");
  });

  it("suppresses the live countdown for imprecise launch dates", async () => {
    mockFetch.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/api/spacex/summary")) {
        return Promise.resolve({
          ok: true,
          json: async () => impreciseSummary,
        });
      }

      if (url.includes("/api/spacex/launches?status=upcoming")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ launches: [impreciseLaunch] }),
        });
      }

      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    await act(async () => {
      root.render(
        <SpaceXMissionControlClient initialState={DEFAULT_MISSION_CONTROL_STATE} />
      );
    });
    await flushPromises();

    expect(container.querySelector('[data-testid="mission-countdown"]')).toBeNull();
    expect(container.textContent).toContain("Scheduled for");
  });

  describe("a launch opened across the Upcoming and Past switch", () => {
    const pastState: MissionControlSearchState = { ...DEFAULT_MISSION_CONTROL_STATE, status: "past" };

    async function renderPastBoard() {
      // The upcoming list never arrives, so the board still holds the past cards.
      mockFetch.mockImplementation(() => new Promise(() => undefined));
      currentSearchParams = new URLSearchParams("status=past");
      await act(async () => {
        root.render(
          <SpaceXMissionControlClient
            initialState={pastState}
            initialData={createInitialData({ launches: [pastLaunch] })}
          />
        );
      });
      await flushPromises();
    }

    async function moveToUpcomingLaunch() {
      currentSearchParams = new URLSearchParams(`launch=${upcomingLaunch.id}`);
      await act(async () => {
        root.render(
          <SpaceXMissionControlClient
            initialState={pastState}
            initialData={createInitialData({ launches: [pastLaunch] })}
          />
        );
      });
      await flushPromises();
    }

    it("keeps the masthead's mission in the URL when Inspect mission is pressed from the Past board", async () => {
      await renderPastBoard();

      const inspect = Array.from(container.querySelectorAll("button")).find((button) =>
        button.textContent?.includes("Inspect mission")
      ) as HTMLButtonElement;
      await act(async () => inspect.click());
      expect(mockPush).toHaveBeenLastCalledWith(
        `/spacex-mission-control?launch=${upcomingLaunch.id}`,
        { scroll: false }
      );

      await moveToUpcomingLaunch();

      expect(mockReplace).not.toHaveBeenCalled();
      // The past cards clear while the upcoming list loads, so none sits under the Upcoming tab.
      expect(container.querySelector(`[data-testid="mission-card-${pastLaunch.id}"]`)).toBeNull();
    });

    it("keeps a launch that Back or Forward lands on while the other board's list is still loading", async () => {
      await renderPastBoard();
      await moveToUpcomingLaunch();

      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("shows the board's error and none of the other board's cards when Back lands on a list that fails", async () => {
      await renderPastBoard();
      mockFetch.mockImplementation((input: RequestInfo | URL) =>
        String(input).includes("/api/spacex/launches?status=upcoming")
          ? Promise.resolve({ ok: false, status: 503, json: async () => ({ error: "Board down" }) })
          : new Promise(() => undefined)
      );

      currentSearchParams = new URLSearchParams("status=upcoming");
      await act(async () => {
        root.render(
          <SpaceXMissionControlClient
            initialState={pastState}
            initialData={createInitialData({ launches: [pastLaunch] })}
          />
        );
      });
      await flushPromises();

      expect(container.querySelector(`[data-testid="mission-card-${pastLaunch.id}"]`)).toBeNull();
      expect(container.querySelector('[data-testid="mission-board"] [role="alert"]')?.textContent).toContain(
        "Board down"
      );
    });

    it("drops a launch the other board's list does not hold once that list arrives", async () => {
      await renderPastBoard();
      mockFetch.mockImplementation((input: RequestInfo | URL) =>
        String(input).includes("/api/spacex/launches?status=upcoming&limit=10")
          ? Promise.resolve({ ok: true, json: async () => ({ launches: [upcomingLaunch] }) })
          : new Promise(() => undefined)
      );

      currentSearchParams = new URLSearchParams(`launch=${pastLaunch.id}`);
      await act(async () => {
        root.render(
          <SpaceXMissionControlClient
            initialState={pastState}
            initialData={createInitialData({ launches: [pastLaunch] })}
          />
        );
      });
      await flushPromises();

      expect(mockReplace).toHaveBeenLastCalledWith("/spacex-mission-control", { scroll: false });
    });
  });
});
