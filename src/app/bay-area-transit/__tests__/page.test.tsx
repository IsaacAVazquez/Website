import { render } from "@testing-library/react";
import { bayAreaTransitSnapshot } from "@/data/bayAreaTransitSnapshot";
import { getTransitStationBoard, getTransitSummary } from "@/lib/bayAreaTransitSnapshot";
import { BayAreaTransitClient } from "../bay-area-transit-client";
import BayAreaTransitPage from "../page";

jest.mock("@/lib/bayAreaTransitSnapshot", () => ({
  getTransitSummary: jest.fn(),
  getTransitStationBoard: jest.fn(),
}));
jest.mock("../bay-area-transit-client", () => ({ BayAreaTransitClient: jest.fn(() => null) }));

const summary = {
  ...bayAreaTransitSnapshot.summary,
  defaultStation: "embr",
  stations: ["embr", "mont"].map((id) => ({
    id, abbr: id.toUpperCase(), name: id, city: "SF", latitude: 37.79, longitude: -122.39, lines: ["Yellow"],
  })),
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getTransitSummary).mockResolvedValue(summary);
  jest.mocked(getTransitStationBoard).mockImplementation(async (id) => ({
    id, abbr: id.toUpperCase(), name: id, departures: [], generatedAt: "2026-01-02T10:00:00Z",
  }));
});

async function loadPage(station?: string) {
  const searchParams = Promise.resolve({ station, view: "advisories" });
  render(await BayAreaTransitPage({ searchParams }));
  return jest.mocked(BayAreaTransitClient).mock.calls[0][0];
}

it("preloads a shared station after trimming and normalizing its abbreviation", async () => {
  const props = await loadPage(" MONT ");
  expect(props.initialState).toEqual({ station: "mont", view: "advisories" });
  expect(getTransitStationBoard).toHaveBeenCalledWith("mont");
  expect(props.initialStationBoard?.id).toBe("mont");
});

it("fetches only the default board for a well-formed but unknown station", async () => {
  const props = await loadPage("unknown");
  expect(getTransitStationBoard).toHaveBeenCalledTimes(1);
  expect(getTransitStationBoard).toHaveBeenCalledWith("embr");
  expect(props.initialStationBoard?.id).toBe("embr");
});

it("preserves the network and selected station when departure loading fails", async () => {
  jest.mocked(getTransitStationBoard).mockRejectedValueOnce(new Error("Offline"));
  const props = await loadPage("mont");
  expect(props.initialStationBoard).toBeNull();
  expect(props.initialState.station).toBe("mont");
  expect(props.summary).toBe(summary);
});

it("skips the board request when the network has no default or stations", async () => {
  jest.mocked(getTransitSummary).mockResolvedValueOnce({ ...summary, defaultStation: null, stations: [] });
  const props = await loadPage();
  expect(getTransitStationBoard).not.toHaveBeenCalled();
  expect(props.initialStationBoard).toBeNull();
});
