import bayAreaTransitSnapshot from "@/data/bayAreaTransitSnapshot.json";
import formula1Snapshot from "@/data/formula1Snapshot.json";
import nbaSnapshot from "@/data/nbaSnapshot.json";
import nflSnapshot from "@/data/nflSnapshot.json";
import { normalizeHexColor } from "@/lib/hexColor";

describe("normalizeHexColor", () => {
  it.each([
    ["#00338D", "#00338D"],
    ["552583", "#552583"],
    [" #ffff33 ", "#ffff33"],
  ])("reads %p as %p", (raw, expected) => {
    expect(normalizeHexColor(raw)).toBe(expected);
  });

  it.each([
    "#fff;position:fixed;inset:0",
    "#00338D;position:fixed",
    "#00338D\n;inset:0",
    "red",
    "url(//example.com)",
    "#fff",
    "##00338D",
    "",
    552583,
    null,
    undefined,
  ])("reads %p as no colour", (raw) => {
    expect(normalizeHexColor(raw)).toBeNull();
  });
});

const COLOR_KEYS = new Set(["primaryColor", "secondaryColor", "teamColor", "hexColor"]);

function collectColors(value: unknown): unknown[] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) =>
    COLOR_KEYS.has(key) && child !== null ? [child] : collectColors(child)
  );
}

it.each([
  ["Bay Area Transit", bayAreaTransitSnapshot],
  ["Formula 1", formula1Snapshot],
  ["NBA", nbaSnapshot],
  ["NFL", nflSnapshot],
])("accepts every colour in the committed %s snapshot", (_name, snapshot) => {
  const colors = collectColors(snapshot);
  expect(colors.length).toBeGreaterThan(0);
  expect(colors.filter((color) => normalizeHexColor(color) === null)).toEqual([]);
});
