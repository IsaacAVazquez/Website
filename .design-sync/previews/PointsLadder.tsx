import * as React from "react";
import { PointsLadder } from "isaac-vazquez-portfolio";

// The Premier League table on December 21, 2026, from football-data.org.
const clubs = [
  {"id": "57", "position": 1, "points": 37, "label": "ARS", "accentColor": "#EF0107"},
  {"id": "65", "position": 2, "points": 31, "label": "MCI", "accentColor": "#6CABDD"},
  {"id": "397", "position": 3, "points": 30, "label": "BHA", "accentColor": "#0057B8"},
  {"id": "64", "position": 4, "points": 29, "label": "LIV", "accentColor": "#C8102E"},
  {"id": "341", "position": 5, "points": 27, "label": "LEE", "accentColor": "#1D428A"},
  {"id": "402", "position": 6, "points": 25, "label": "BRE", "accentColor": "#E30613"},
  {"id": "67", "position": 7, "points": 25, "label": "NEW", "accentColor": "#241F20"},
  {"id": "322", "position": 8, "points": 24, "label": "HUL", "accentColor": "#F18A00"},
  {"id": "61", "position": 9, "points": 23, "label": "CHE", "accentColor": "#034694"},
  {"id": "1044", "position": 10, "points": 23, "label": "BOU", "accentColor": "#DA020E"},
  {"id": "58", "position": 11, "points": 22, "label": "AVL", "accentColor": "#670E36"},
  {"id": "73", "position": 12, "points": 20, "label": "TOT", "accentColor": "#132257"},
  {"id": "351", "position": 13, "points": 18, "label": "NOT", "accentColor": "#DD0000"},
  {"id": "62", "position": 14, "points": 18, "label": "EVE", "accentColor": "#003399"},
  {"id": "1076", "position": 15, "points": 16, "label": "COV", "accentColor": "#78D0F2"},
  {"id": "71", "position": 16, "points": 14, "label": "SUN", "accentColor": "#EB172B"},
  {"id": "63", "position": 17, "points": 13, "label": "FUL", "accentColor": "#000000"},
  {"id": "354", "position": 18, "points": 12, "label": "CRY", "accentColor": "#1B458F"},
  {"id": "349", "position": 19, "points": 12, "label": "IPS", "accentColor": "#3A64A3"},
  {"id": "66", "position": 20, "points": 11, "label": "MUN", "accentColor": "#DA291C"},
];

export const LeagueSeason = () => {
  const [selectedId, setSelectedId] = React.useState<string | null>("57");
  return (
    <PointsLadder
      title="Premier League points ladder"
      clubs={clubs}
      selectedId={selectedId}
      onSelect={setSelectedId}
    />
  );
};

export const BeforeTheSeason = () => (
  <PointsLadder title="Premier League points ladder" clubs={[]} selectedId={null} onSelect={() => {}} />
);
