import * as React from "react";
import { SeedLadder, seedLadder } from "isaac-vazquez-portfolio";

// The Eastern Conference on December 21, 2026, from ESPN.
type Team = {
  id: string;
  name: string;
  shortName: string;
  seed: number;
  wins: number;
  losses: number;
  record: string;
  color: string | null;
  gb: string;
  streak: string;
};

const east: Team[] = [
  {"id": "bos", "name": "Boston Celtics", "shortName": "Celtics", "seed": 1, "wins": 21, "losses": 8, "record": "21-8", "color": null, "gb": "0", "streak": "W9"},
  {"id": "phi", "name": "Philadelphia 76ers", "shortName": "76ers", "seed": 2, "wins": 19, "losses": 9, "record": "19-9", "color": null, "gb": "1.5", "streak": "W1"},
  {"id": "mia", "name": "Miami Heat", "shortName": "Heat", "seed": 3, "wins": 19, "losses": 9, "record": "19-9", "color": null, "gb": "1.5", "streak": "W2"},
  {"id": "atl", "name": "Atlanta Hawks", "shortName": "Hawks", "seed": 4, "wins": 17, "losses": 11, "record": "17-11", "color": null, "gb": "3.5", "streak": "L1"},
  {"id": "det", "name": "Detroit Pistons", "shortName": "Pistons", "seed": 5, "wins": 16, "losses": 12, "record": "16-12", "color": null, "gb": "4.5", "streak": "L1"},
  {"id": "ny", "name": "New York Knicks", "shortName": "Knicks", "seed": 6, "wins": 15, "losses": 13, "record": "15-13", "color": null, "gb": "5.5", "streak": "L1"},
  {"id": "orl", "name": "Orlando Magic", "shortName": "Magic", "seed": 7, "wins": 14, "losses": 13, "record": "14-13", "color": null, "gb": "6", "streak": "L1"},
  {"id": "tor", "name": "Toronto Raptors", "shortName": "Raptors", "seed": 8, "wins": 12, "losses": 16, "record": "12-16", "color": null, "gb": "8.5", "streak": "W2"},
  {"id": "chi", "name": "Chicago Bulls", "shortName": "Bulls", "seed": 9, "wins": 12, "losses": 16, "record": "12-16", "color": null, "gb": "8.5", "streak": "L1"},
  {"id": "ind", "name": "Indiana Pacers", "shortName": "Pacers", "seed": 10, "wins": 12, "losses": 16, "record": "12-16", "color": null, "gb": "8.5", "streak": "W1"},
  {"id": "cle", "name": "Cleveland Cavaliers", "shortName": "Cavaliers", "seed": 11, "wins": 12, "losses": 17, "record": "12-17", "color": null, "gb": "9", "streak": "W1"},
  {"id": "bkn", "name": "Brooklyn Nets", "shortName": "Nets", "seed": 12, "wins": 10, "losses": 18, "record": "10-18", "color": null, "gb": "10.5", "streak": "W1"},
  {"id": "wsh", "name": "Washington Wizards", "shortName": "Wizards", "seed": 13, "wins": 10, "losses": 19, "record": "10-19", "color": null, "gb": "11", "streak": "L1"},
  {"id": "cha", "name": "Charlotte Hornets", "shortName": "Hornets", "seed": 14, "wins": 9, "losses": 18, "record": "9-18", "color": null, "gb": "11", "streak": "L1"},
  {"id": "mil", "name": "Milwaukee Bucks", "shortName": "Bucks", "seed": 15, "wins": 5, "losses": 25, "record": "5-25", "color": null, "gb": "16.5", "streak": "L7"},
];

const teamColors: Record<string, string> = {
  bos: "#007a33",
  phi: "#006bb6",
  mia: "#98002e",
  atl: "#e03a3e",
  det: "#c8102e",
  ny: "#f58426",
};

// SeedLadder reads this palette from an ancestor. The band colours are data,
// so a page can set its own.
const palette = {
  "--sb-bg": "var(--c97-surface)",
  "--sb-ink": "var(--c97-ink)",
  "--sb-ink-2": "var(--c97-ink-2)",
  "--sb-rule": "var(--c97-rule)",
  "--sb-rule-strong": "var(--c97-ink-2)",
  "--sb-raise": "var(--c97-panel)",
  "--sl-band-0": "var(--c97-positive)",
  "--sl-band-1": "var(--c97-warning)",
  "--sl-band-2": "var(--c97-label)",
} as React.CSSProperties;

const columns = [
  { key: "gb", label: "GB", title: "Games back of the conference leader", value: (team: Team) => team.gb },
  { key: "strk", label: "Strk", title: "Current streak", value: (team: Team) => team.streak },
];

const teams = east.map((team) => ({ ...team, color: teamColors[team.id] ?? null }));

export const Conference = () => {
  const [selectedId, setSelectedId] = React.useState<string | null>("bos");
  const ladder = seedLadder(teams, [
    { label: "In", throughSeed: 6 },
    { label: "Play-in", throughSeed: 10 },
    { label: "Out" },
  ]);
  return (
    <div style={palette}>
      <SeedLadder
        conferences={[{ id: "east", label: "Eastern Conference", ladder }]}
        columns={columns}
        lineLabels={["Playoff line", "Play-in line"]}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />
    </div>
  );
};

export const PlayoffSeedsOnly = () => {
  const [selectedId, setSelectedId] = React.useState<string | null>("bos");
  const ladder = seedLadder(teams, [
    { label: "In", throughSeed: 6 },
    { label: "Play-in", throughSeed: 10 },
    { label: "Out" },
  ]);
  return (
    <div style={palette}>
      <SeedLadder
        conferences={[{ id: "east", label: "Eastern Conference", ladder }]}
        columns={columns}
        lineLabels={["Playoff line", "Play-in line"]}
        selectedId={selectedId}
        onSelect={setSelectedId}
        isBandVisible={(index) => index === 0}
      />
    </div>
  );
};
