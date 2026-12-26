import { bayAreaTransitSnapshot } from "@/data/bayAreaTransitSnapshot";
import { BART_LINE_COLORS, transitLineColor } from "../bayAreaTransitLineColors";

it("gives no two BART lines the same colour", () => {
  const colors = [...BART_LINE_COLORS.values()];
  expect(new Set(colors).size).toBe(colors.length);
});

it("lists every line in the committed snapshot, so none of them waits on the feed's colour", () => {
  const names = bayAreaTransitSnapshot.summary.lines.map((line) => line.colorName.toLowerCase());
  expect(names.length).toBeGreaterThan(0);
  expect(names.filter((name) => !BART_LINE_COLORS.has(name))).toEqual([]);
});

it("goes by the line's name over the colour the feed sent", () => {
  // What the route feed sent on the morning of December 23, 2026.
  expect(transitLineColor("Green", "#FF9933")).toBe("#339933");
  expect(transitLineColor(" ORANGE ", "#FF0000")).toBe("#ff9933");
});

it("falls back to the feed's colour for a line BART adds, and to grey when that is no colour", () => {
  expect(transitLineColor("Purple", "663399")).toBe("#663399");
  expect(transitLineColor("Purple", "#fff;position:fixed")).toBe("#888888");
});
