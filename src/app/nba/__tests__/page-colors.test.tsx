import type { ReactElement } from "react";

const mockClient = jest.fn((_props: { teamColors: Record<string, string | null> }) => null);
jest.mock("../nba-client", () => ({
  NbaClient: (props: { teamColors: Record<string, string | null> }) => mockClient(props),
}));
jest.mock("@/data/nbaSnapshot", () => {
  const actual = jest.requireActual("@/data/nbaSnapshot");
  const [first, second, ...rest] = Object.entries<{ team: object }>(actual.nbaSnapshot.teamSnapshots);
  const paint = ([id, snapshot]: [string, { team: object }], primaryColor: string) => [
    id,
    { ...snapshot, team: { ...snapshot.team, primaryColor } },
  ];
  return {
    ...actual,
    nbaSnapshot: {
      ...actual.nbaSnapshot,
      teamSnapshots: Object.fromEntries([
        paint(first, "#fff;position:fixed;inset:0"),
        paint(second, "552583"),
        ...rest,
      ]),
    },
  };
});

import { render } from "@testing-library/react";
import { nbaSnapshot } from "@/data/nbaSnapshot";
import NbaPage from "../page";

it("hands the client only hex colours, whatever the snapshot holds", async () => {
  render((await NbaPage({ searchParams: Promise.resolve({}) })) as ReactElement);
  const { teamColors } = mockClient.mock.calls[0][0];
  const [first, second] = Object.keys(nbaSnapshot.teamSnapshots);
  expect(teamColors[first]).toBeNull();
  expect(teamColors[second]).toBe("#552583");
});
