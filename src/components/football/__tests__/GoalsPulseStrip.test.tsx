import { render, screen } from "@testing-library/react";
import { GoalsPulseStrip, matchdayRangeLabel } from "../GoalsPulseStrip";

const run = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => ({
    matchday: from + index,
    totalGoals: 20 + index,
  }));

describe("matchdayRangeLabel", () => {
  it("names an unbroken run by its ends", () => {
    expect(matchdayRangeLabel(run(1, 16))).toBe("MD 1 to 16");
    expect(matchdayRangeLabel(run(1, 1))).toBe("MD 1");
  });

  it("lists a matchday played out of turn apart from the run", () => {
    // La Liga on 2026-12-10: matchdays 1 to 15, and one fixture of matchday 23
    // played early. "MD 1 to 23" claimed eight matchdays that had not happened.
    const series = [...run(1, 15), { matchday: 23, totalGoals: 7 }];
    expect(matchdayRangeLabel(series)).toBe("MD 1 to 15, 23");
  });
});

describe("GoalsPulseStrip", () => {
  it("inks the last matchday of the unbroken run, not a fixture played early", () => {
    render(<GoalsPulseStrip data={[...run(1, 15), { matchday: 23, totalGoals: 7 }]} />);

    expect(screen.getByText("MD 1 to 15, 23")).toBeInTheDocument();
    expect(screen.getByTitle(/^Matchday 15 /).style.background).toBe("var(--c97-ink)");
    expect(screen.getByTitle(/^Matchday 23 /).style.background).not.toBe("var(--c97-ink)");
  });
});
