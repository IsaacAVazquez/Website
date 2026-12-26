import { crestUrl } from "../crestUrl";

describe("crestUrl", () => {
  it("asks ESPN for a logo at three times the size it is drawn", () => {
    expect(crestUrl("https://a.espncdn.com/i/teamlogos/nba/500/scoreboard/bos.png", 22)).toBe(
      "https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/500/scoreboard/bos.png&w=66&h=66"
    );
  });

  it.each([
    "https://crests.football-data.org/57.png",
    "https://www.mlbstatic.com/team-logos/147.svg",
    "https://a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/500/kc.png&w=66&h=66",
  ])("leaves %s alone", (address) => {
    expect(crestUrl(address, 22)).toBe(address);
  });
});
