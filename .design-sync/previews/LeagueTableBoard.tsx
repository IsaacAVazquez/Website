import * as React from "react";
import { LeagueTableBoard } from "isaac-vazquez-portfolio";

// A plain shield in the club's colour. The site passes the club's own crest URL.
const shield = (color: string | null) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M16 2l12 4v9c0 8-5 12-12 15C9 27 4 23 4 15V6z" fill="${color ?? "#4a3728"}"/></svg>`,
  );

// The Premier League table on December 21, 2026, from football-data.org.
const table: React.ComponentProps<typeof LeagueTableBoard>["rows"] = [
  {"id": "57", "position": 1, "name": "Arsenal FC", "shortName": "Arsenal", "code": "ARS", "crest": null, "accentColor": "#EF0107", "played": 16, "won": 11, "draw": 4, "lost": 1, "goalsFor": 28, "goalsAgainst": 14, "goalDifference": 14, "points": 37, "form": ["W", "W", "D", "D", "D"]},
  {"id": "65", "position": 2, "name": "Manchester City FC", "shortName": "Man City", "code": "MCI", "crest": null, "accentColor": "#6CABDD", "played": 16, "won": 9, "draw": 4, "lost": 3, "goalsFor": 32, "goalsAgainst": 21, "goalDifference": 11, "points": 31, "form": ["W", "D", "D", "W", "D"]},
  {"id": "397", "position": 3, "name": "Brighton & Hove Albion FC", "shortName": "Brighton Hove", "code": "BHA", "crest": null, "accentColor": "#0057B8", "played": 16, "won": 9, "draw": 3, "lost": 4, "goalsFor": 32, "goalsAgainst": 11, "goalDifference": 21, "points": 30, "form": ["W", "W", "D", "D", "L"]},
  {"id": "64", "position": 4, "name": "Liverpool FC", "shortName": "Liverpool", "code": "LIV", "crest": null, "accentColor": "#C8102E", "played": 16, "won": 8, "draw": 5, "lost": 3, "goalsFor": 23, "goalsAgainst": 16, "goalDifference": 7, "points": 29, "form": ["W", "D", "L", "W", "D"]},
  {"id": "341", "position": 5, "name": "Leeds United FC", "shortName": "Leeds United", "code": "LEE", "crest": null, "accentColor": "#1D428A", "played": 16, "won": 7, "draw": 6, "lost": 3, "goalsFor": 22, "goalsAgainst": 12, "goalDifference": 10, "points": 27, "form": ["W", "D", "W", "L", "W"]},
  {"id": "402", "position": 6, "name": "Brentford FC", "shortName": "Brentford", "code": "BRE", "crest": null, "accentColor": "#E30613", "played": 16, "won": 6, "draw": 7, "lost": 3, "goalsFor": 29, "goalsAgainst": 17, "goalDifference": 12, "points": 25, "form": ["L", "W", "D", "D", "W"]},
  {"id": "67", "position": 7, "name": "Newcastle United FC", "shortName": "Newcastle", "code": "NEW", "crest": null, "accentColor": "#241F20", "played": 16, "won": 7, "draw": 4, "lost": 5, "goalsFor": 25, "goalsAgainst": 21, "goalDifference": 4, "points": 25, "form": ["W", "W", "L", "W", "W"]},
  {"id": "322", "position": 8, "name": "Hull City AFC", "shortName": "Hull City", "code": "HUL", "crest": null, "accentColor": "#F18A00", "played": 16, "won": 6, "draw": 6, "lost": 4, "goalsFor": 22, "goalsAgainst": 16, "goalDifference": 6, "points": 24, "form": ["L", "W", "W", "D", "W"]},
  {"id": "61", "position": 9, "name": "Chelsea FC", "shortName": "Chelsea", "code": "CHE", "crest": null, "accentColor": "#034694", "played": 15, "won": 7, "draw": 2, "lost": 6, "goalsFor": 30, "goalsAgainst": 27, "goalDifference": 3, "points": 23, "form": ["D", "W", "W", "L", "L"]},
  {"id": "1044", "position": 10, "name": "AFC Bournemouth", "shortName": "Bournemouth", "code": "BOU", "crest": null, "accentColor": "#DA020E", "played": 16, "won": 6, "draw": 5, "lost": 5, "goalsFor": 22, "goalsAgainst": 22, "goalDifference": 0, "points": 23, "form": ["D", "L", "L", "D", "W"]},
  {"id": "58", "position": 11, "name": "Aston Villa FC", "shortName": "Aston Villa", "code": "AVL", "crest": null, "accentColor": "#670E36", "played": 15, "won": 5, "draw": 7, "lost": 3, "goalsFor": 27, "goalsAgainst": 23, "goalDifference": 4, "points": 22, "form": ["W", "D", "W", "D", "D"]},
  {"id": "73", "position": 12, "name": "Tottenham Hotspur FC", "shortName": "Tottenham", "code": "TOT", "crest": null, "accentColor": "#132257", "played": 16, "won": 5, "draw": 5, "lost": 6, "goalsFor": 17, "goalsAgainst": 17, "goalDifference": 0, "points": 20, "form": ["L", "L", "D", "D", "W"]},
  {"id": "351", "position": 13, "name": "Nottingham Forest FC", "shortName": "Nottingham", "code": "NOT", "crest": null, "accentColor": "#DD0000", "played": 16, "won": 4, "draw": 6, "lost": 6, "goalsFor": 17, "goalsAgainst": 21, "goalDifference": -4, "points": 18, "form": ["W", "D", "D", "D", "W"]},
  {"id": "62", "position": 14, "name": "Everton FC", "shortName": "Everton", "code": "EVE", "crest": null, "accentColor": "#003399", "played": 16, "won": 4, "draw": 6, "lost": 6, "goalsFor": 18, "goalsAgainst": 23, "goalDifference": -5, "points": 18, "form": ["L", "L", "D", "L", "D"]},
  {"id": "1076", "position": 15, "name": "Coventry City FC", "shortName": "Coventry City", "code": "COV", "crest": null, "accentColor": "#78D0F2", "played": 16, "won": 5, "draw": 1, "lost": 10, "goalsFor": 17, "goalsAgainst": 34, "goalDifference": -17, "points": 16, "form": ["D", "L", "L", "W", "L"]},
  {"id": "71", "position": 16, "name": "Sunderland AFC", "shortName": "Sunderland", "code": "SUN", "crest": null, "accentColor": "#EB172B", "played": 16, "won": 3, "draw": 5, "lost": 8, "goalsFor": 14, "goalsAgainst": 25, "goalDifference": -11, "points": 14, "form": ["D", "D", "W", "L", "L"]},
  {"id": "63", "position": 17, "name": "Fulham FC", "shortName": "Fulham", "code": "FUL", "crest": null, "accentColor": "#000000", "played": 16, "won": 2, "draw": 7, "lost": 7, "goalsFor": 15, "goalsAgainst": 23, "goalDifference": -8, "points": 13, "form": ["L", "L", "D", "D", "L"]},
  {"id": "354", "position": 18, "name": "Crystal Palace FC", "shortName": "Crystal Palace", "code": "CRY", "crest": null, "accentColor": "#1B458F", "played": 16, "won": 3, "draw": 3, "lost": 10, "goalsFor": 22, "goalsAgainst": 38, "goalDifference": -16, "points": 12, "form": ["D", "W", "D", "L", "L"]},
  {"id": "349", "position": 19, "name": "Ipswich Town FC", "shortName": "Ipswich Town", "code": "IPS", "crest": null, "accentColor": "#3A64A3", "played": 16, "won": 3, "draw": 3, "lost": 10, "goalsFor": 18, "goalsAgainst": 35, "goalDifference": -17, "points": 12, "form": ["L", "L", "L", "L", "D"]},
  {"id": "66", "position": 20, "name": "Manchester United FC", "shortName": "Man United", "code": "MUN", "crest": null, "accentColor": "#DA291C", "played": 16, "won": 2, "draw": 5, "lost": 9, "goalsFor": 21, "goalsAgainst": 35, "goalDifference": -14, "points": 11, "form": ["L", "L", "W", "L", "L"]},
];
const rows = table.map((row) => ({ ...row, crest: shield(row.accentColor) }));
const recentFixtures: React.ComponentProps<typeof LeagueTableBoard>["recentFixtures"] = [
  {"id": "560699", "utcDate": "2026-12-20T16:30:00Z", "status": "FINISHED", "matchday": 16, "homeTeam": {"id": "57", "shortName": "Arsenal", "tla": "ARS", "crest": null}, "awayTeam": {"id": "66", "shortName": "Man United", "tla": "MUN", "crest": null}, "score": {"winner": "HOME_TEAM", "home": 3, "away": 2}},
  {"id": "560693", "utcDate": "2026-12-20T14:00:00Z", "status": "FINISHED", "matchday": 16, "homeTeam": {"id": "397", "shortName": "Brighton Hove", "tla": "BHA", "crest": null}, "awayTeam": {"id": "349", "shortName": "Ipswich Town", "tla": "IPS", "crest": null}, "score": {"winner": "HOME_TEAM", "home": 4, "away": 0}},
  {"id": "560694", "utcDate": "2026-12-20T14:00:00Z", "status": "FINISHED", "matchday": 16, "homeTeam": {"id": "351", "shortName": "Nottingham", "tla": "NOT", "crest": null}, "awayTeam": {"id": "62", "shortName": "Everton", "tla": "EVE", "crest": null}, "score": {"winner": "HOME_TEAM", "home": 2, "away": 1}},
  {"id": "560697", "utcDate": "2026-12-20T14:00:00Z", "status": "FINISHED", "matchday": 16, "homeTeam": {"id": "71", "shortName": "Sunderland", "tla": "SUN", "crest": null}, "awayTeam": {"id": "354", "shortName": "Crystal Palace", "tla": "CRY", "crest": null}, "score": {"winner": "DRAW", "home": 2, "away": 2}},
  {"id": "560700", "utcDate": "2026-12-19T17:30:00Z", "status": "FINISHED", "matchday": 16, "homeTeam": {"id": "64", "shortName": "Liverpool", "tla": "LIV", "crest": null}, "awayTeam": {"id": "73", "shortName": "Tottenham", "tla": "TOT", "crest": null}, "score": {"winner": "HOME_TEAM", "home": 2, "away": 1}},
  {"id": "560692", "utcDate": "2026-12-19T15:00:00Z", "status": "FINISHED", "matchday": 16, "homeTeam": {"id": "341", "shortName": "Leeds United", "tla": "LEE", "crest": null}, "awayTeam": {"id": "63", "shortName": "Fulham", "tla": "FUL", "crest": null}, "score": {"winner": "HOME_TEAM", "home": 3, "away": 0}},
  {"id": "560696", "utcDate": "2026-12-19T15:00:00Z", "status": "FINISHED", "matchday": 16, "homeTeam": {"id": "65", "shortName": "Man City", "tla": "MCI", "crest": null}, "awayTeam": {"id": "322", "shortName": "Hull City", "tla": "HUL", "crest": null}, "score": {"winner": "HOME_TEAM", "home": 2, "away": 1}},
  {"id": "560698", "utcDate": "2026-12-19T15:00:00Z", "status": "FINISHED", "matchday": 16, "homeTeam": {"id": "1044", "shortName": "Bournemouth", "tla": "BOU", "crest": null}, "awayTeam": {"id": "1076", "shortName": "Coventry City", "tla": "COV", "crest": null}, "score": {"winner": "DRAW", "home": 1, "away": 1}},
];
const upcomingFixtures: React.ComponentProps<typeof LeagueTableBoard>["recentFixtures"] = [
  {"id": "560701", "utcDate": "2026-12-21T20:00:00Z", "status": "TIMED", "matchday": 16, "homeTeam": {"id": "61", "shortName": "Chelsea", "tla": "CHE", "crest": null}, "awayTeam": {"id": "58", "shortName": "Aston Villa", "tla": "AVL", "crest": null}, "score": {"winner": null, "home": null, "away": null}},
  {"id": "560702", "utcDate": "2026-12-26T12:30:00Z", "status": "TIMED", "matchday": 17, "homeTeam": {"id": "58", "shortName": "Aston Villa", "tla": "AVL", "crest": null}, "awayTeam": {"id": "341", "shortName": "Leeds United", "tla": "LEE", "crest": null}, "score": {"winner": null, "home": null, "away": null}},
  {"id": "560705", "utcDate": "2026-12-26T15:00:00Z", "status": "TIMED", "matchday": 17, "homeTeam": {"id": "62", "shortName": "Everton", "tla": "EVE", "crest": null}, "awayTeam": {"id": "71", "shortName": "Sunderland", "tla": "SUN", "crest": null}, "score": {"winner": null, "home": null, "away": null}},
  {"id": "560708", "utcDate": "2026-12-26T15:00:00Z", "status": "TIMED", "matchday": 17, "homeTeam": {"id": "63", "shortName": "Fulham", "tla": "FUL", "crest": null}, "awayTeam": {"id": "397", "shortName": "Brighton Hove", "tla": "BHA", "crest": null}, "score": {"winner": null, "home": null, "away": null}},
  {"id": "560709", "utcDate": "2026-12-26T15:00:00Z", "status": "TIMED", "matchday": 17, "homeTeam": {"id": "73", "shortName": "Tottenham", "tla": "TOT", "crest": null}, "awayTeam": {"id": "1044", "shortName": "Bournemouth", "tla": "BOU", "crest": null}, "score": {"winner": null, "home": null, "away": null}},
  {"id": "560711", "utcDate": "2026-12-26T15:00:00Z", "status": "TIMED", "matchday": 17, "homeTeam": {"id": "349", "shortName": "Ipswich Town", "tla": "IPS", "crest": null}, "awayTeam": {"id": "402", "shortName": "Brentford", "tla": "BRE", "crest": null}, "score": {"winner": null, "home": null, "away": null}},
  {"id": "560710", "utcDate": "2026-12-26T17:30:00Z", "status": "TIMED", "matchday": 17, "homeTeam": {"id": "322", "shortName": "Hull City", "tla": "HUL", "crest": null}, "awayTeam": {"id": "64", "shortName": "Liverpool", "tla": "LIV", "crest": null}, "score": {"winner": null, "home": null, "away": null}},
  {"id": "560707", "utcDate": "2026-12-26T20:00:00Z", "status": "TIMED", "matchday": 17, "homeTeam": {"id": "67", "shortName": "Newcastle", "tla": "NEW", "crest": null}, "awayTeam": {"id": "65", "shortName": "Man City", "tla": "MCI", "crest": null}, "score": {"winner": null, "home": null, "away": null}},
];
const goalsPerMatchday = [30, 32, 23, 29, 27, 36, 26, 19, 21, 30, 30, 33, 22, 27, 34, 32].map((totalGoals, i) => ({
  matchday: i + 1,
  totalGoals,
}));
const scorers = [
  {"rank": 1, "name": "Erling Haaland", "clubCode": "Man City", "value": 15},
  {"rank": 2, "name": "Dominic Calvert-Lewin", "clubCode": "Leeds United", "value": 9},
  {"rank": 3, "name": "Nicolas Jackson", "clubCode": "Aston Villa", "value": 9},
  {"rank": 4, "name": "Harvey Barnes", "clubCode": "Newcastle", "value": 8},
  {"rank": 5, "name": "Thierno Barry", "clubCode": "Everton", "value": 7},
  {"rank": 6, "name": "Alexander Isak", "clubCode": "Liverpool", "value": 7},
  {"rank": 7, "name": "Bruno Fernandes", "clubCode": "Man United", "value": 7},
  {"rank": 8, "name": "Oliver McBurnie", "clubCode": "Hull City", "value": 7},
  {"rank": 9, "name": "Kai Havertz", "clubCode": "Arsenal", "value": 6},
  {"rank": 10, "name": "Marcus Tavernier", "clubCode": "Bournemouth", "value": 6},
];
const assists = [
  {"rank": 1, "name": "Bruno Fernandes", "clubCode": "Man United", "value": 4},
  {"rank": 2, "name": "Harvey Barnes", "clubCode": "Newcastle", "value": 3},
  {"rank": 3, "name": "Oliver McBurnie", "clubCode": "Hull City", "value": 3},
  {"rank": 4, "name": "Dominic Calvert-Lewin", "clubCode": "Leeds United", "value": 2},
  {"rank": 5, "name": "Thierno Barry", "clubCode": "Everton", "value": 2},
  {"rank": 6, "name": "Nicolas Jackson", "clubCode": "Aston Villa", "value": 1},
  {"rank": 7, "name": "Kai Havertz", "clubCode": "Arsenal", "value": 1},
  {"rank": 8, "name": "Marcus Tavernier", "clubCode": "Bournemouth", "value": 1},
];

const views = [
  { id: "table", label: "Full table", count: rows.length },
  { id: "europe", label: "European places", count: 6 },
  { id: "relegation", label: "Relegation places", count: 3 },
];

const idsFor = (view: string) =>
  new Set(
    rows
      .filter((row) => view === "table" || (view === "europe" ? row.position <= 6 : row.position > 17))
      .map((row) => row.id),
  );

const config = {
  title: "Premier League",
  leagueName: "Premier League",
  standfirst: "How many points separate each club from the title, Europe, and the drop.",
  idPrefix: "pl",
  officialHref: "https://www.premierleague.com",
  officialLabel: "Premier League site",
};

export const FullTable = () => {
  const [view, setView] = React.useState("table");
  const [detail, setDetail] = React.useState<"fixtures" | "scorers">("fixtures");
  const [selectedId, setSelectedId] = React.useState<string | null>("57");
  return (
    <LeagueTableBoard
      config={config}
      rows={rows}
      visibleIds={idsFor(view)}
      views={views}
      activeView={view}
      onViewChange={setView}
      selectedId={selectedId}
      onSelect={setSelectedId}
      detail={detail}
      onDetailChange={setDetail}
      matchday={16}
      updatedLabel="Dec 21, 2026"
      recentFixtures={recentFixtures}
      upcomingFixtures={upcomingFixtures}
      goalsPerMatchday={goalsPerMatchday}
      scorers={scorers}
      assists={assists}
      drawer={null}
    />
  );
};

export const EuropeanPlaces = () => {
  const [view, setView] = React.useState("europe");
  const [detail, setDetail] = React.useState<"fixtures" | "scorers">("scorers");
  const [selectedId, setSelectedId] = React.useState<string | null>("57");
  return (
    <LeagueTableBoard
      config={{ ...config, idPrefix: "pl-europe" }}
      rows={rows}
      visibleIds={idsFor(view)}
      views={views}
      activeView={view}
      onViewChange={setView}
      selectedId={selectedId}
      onSelect={setSelectedId}
      detail={detail}
      onDetailChange={setDetail}
      matchday={16}
      updatedLabel="Dec 21, 2026"
      recentFixtures={recentFixtures}
      upcomingFixtures={upcomingFixtures}
      goalsPerMatchday={goalsPerMatchday}
      scorers={scorers}
      assists={assists}
      drawer={null}
    />
  );
};
