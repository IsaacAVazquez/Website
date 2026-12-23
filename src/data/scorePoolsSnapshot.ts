import { usableOdds } from "@/lib/scorePools/odds";
import type { ScorePoolsSnapshot } from "@/types/scorePools";
import raw from "./scorePoolsSnapshot.json";

const committed = raw as ScorePoolsSnapshot;

// Every page reads the snapshot from here, so a bad price already in the file
// never reaches the engine, which throws on one.
export const scorePoolsSnapshot: ScorePoolsSnapshot = {
  ...committed,
  leagues: committed.leagues.map((league) => ({
    ...league,
    fixtures: league.fixtures.map((fixture) => ({ ...fixture, odds: usableOdds(fixture.odds) })),
  })),
};
