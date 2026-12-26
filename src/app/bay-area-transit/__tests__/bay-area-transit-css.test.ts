import fs from "node:fs";
import path from "node:path";

// Rules that no unit render can see. Each one holds a state the page prints
// in words, or a ring or a button that has to stay readable.
const css = fs.readFileSync(path.join(__dirname, "..", "bay-area-transit.css"), "utf8");

/** The declarations of the one rule that opens with this selector. */
function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
}

describe("bay-area-transit.css", () => {
  it("gives the dark board its own ink, so Try again stays readable under the pointer in the light theme", () => {
    expect(block(".c97-transit-board-inner")).toMatch(/--c97-ink:\s*var\(--bt-board-ink\)/);
  });

  it("marks a saved copy with the hollow ring and not the live dot", () => {
    expect(css).toMatch(/\.bt-badge\[data-status="saved"\] \.bt-badge-mark[^{]*\{[^}]*background:\s*transparent/);
  });

  it("draws a station row's focus ring inside the row, since the list clips at its edges", () => {
    expect(block(".bt-root .c97-transit-station-row:focus-visible")).toMatch(/outline-offset:\s*-\d/);
  });

  it("draws the map's focus ring on its frame, which clips a ring on the map and whose tiles cover one inside it", () => {
    expect(block(".c97-transit-map-frame")).toMatch(/overflow:\s*hidden/);
    expect(block(".c97-transit-map-frame:has(.c97-transit-leaflet:focus-visible)")).toMatch(/outline:\s*2px solid/);
  });

  it("wraps a long destination instead of cutting it short", () => {
    // The line break skips the hover rule that ends on the same class.
    const name = block("\n.c97-transit-departure-dest");
    expect(name).toMatch(/overflow-wrap:\s*break-word/);
    expect(name).not.toMatch(/ellipsis|nowrap|hidden/);
  });

  it("holds a station row to the list's width, so a long name cuts short and the swatches stay in view", () => {
    expect(block(".c97-transit-station-list")).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  });
});
