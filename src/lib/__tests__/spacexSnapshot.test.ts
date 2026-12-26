import { getSpaceXSnapshot, getSpaceXSnapshotLaunchDetail } from "@/lib/spacexSnapshot";
import type { MissionLaunchCard } from "@/types/spacex";

// A saved file from before the builder read these two values the way it does now.
jest.mock("@/data/spacexSnapshot.generated.json", () => {
  const leo = {
    id: "leo",
    flightNumber: 770,
    datePrecision: "month",
    payloadCount: 276,
    details: "This constellation is planned to be composed of 3,276 satellites.",
  };
  const starship = {
    id: "starship",
    flightNumber: 759,
    datePrecision: "hour",
    payloadCount: 3,
    details: "5th flight of Starship V3. Starship will deliver 24 Starlink V3 satellites to orbit.",
  };
  const crewed = {
    id: "crewed",
    flightNumber: 740,
    datePrecision: "day",
    payloadCount: 4,
    details: "A crewed flight to the space station.",
  };
  return {
    summary: { heroLaunch: starship, nextLaunch: leo, fallbackLaunch: null },
    upcomingLaunches: [leo],
    pastLaunches: [starship, crewed],
    launchDetails: { starship: { ...starship, crew: [] }, crewed: { ...crewed, crew: [{ id: "1" }] } },
  };
});

const read = (card: MissionLaunchCard | null | undefined) => [card?.flightNumber, card?.payloadCount];

describe("getSpaceXSnapshot", () => {
  it("rereads the flight number and the payload count in every copy of a launch", () => {
    const { summary, upcomingLaunches, pastLaunches, launchDetails } = getSpaceXSnapshot();
    expect(upcomingLaunches.map(read)).toEqual([[null, null]]);
    // The crew count stays, since the text of a crewed flight gives no number.
    expect(pastLaunches.map(read)).toEqual([[759, 24], [740, 4]]);
    expect(read(summary?.heroLaunch)).toEqual([759, 24]);
    expect(read(summary?.nextLaunch)).toEqual([null, null]);
    expect(summary?.fallbackLaunch).toBeNull();
    expect(read(launchDetails.starship)).toEqual([759, 24]);
  });

  it("still finds a launch by its id when its number is gone", () => {
    expect(getSpaceXSnapshotLaunchDetail("leo")).toMatchObject({ id: "leo", flightNumber: null });
  });
});
