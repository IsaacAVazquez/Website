import * as React from "react";
import { Catalog97Shell, Catalog97Slot, ModernButton } from "isaac-vazquez-portfolio";

const steps = [
  { name: "Collect", note: "Pull each source on its own schedule and keep the last good copy." },
  { name: "Check", note: "Compare the new file with the old one before it replaces anything." },
  { name: "Publish", note: "Write the snapshot, then let every page read the same file." },
];

/** A designed page. Each band sets its own surface, and the tokens inside it follow. */
export const DesignedPage = () => (
  <Catalog97Shell>
    <section className="c97-band c97-sheet" data-c97-surface="paper">
      <div className="c97-shell" style={{ display: "grid", gap: "var(--c97-sp-3)" }}>
        <p className="c97-kicker">Field notes</p>
        <h1 className="c97-poster">Data worth reading twice</h1>
        <p className="c97-lead" style={{ maxWidth: "var(--c97-measure-wide)" }}>
          I keep the numbers, the source, and the date they were read on the same page, so a reader
          can check the claim without leaving it.
        </p>
        <div>
          <button type="button" className="c97-btn c97-offset">
            Read the notes
          </button>
        </div>
      </div>
    </section>

    <section className="c97-band c97-sheet" data-c97-surface="ink-teal" data-seam="torn">
      <div className="c97-shell" style={{ display: "grid", gap: "var(--c97-sp-3)" }}>
        <h2 className="c97-poster-sm">How a page gets its data</h2>
        <div className="c97-columns">
          {steps.map((step) => (
            <div key={step.name} style={{ display: "grid", gap: "var(--c97-sp-1)", alignContent: "start" }}>
              <h3 className="c97-serif c97-h3">{step.name}</h3>
              <p className="c97-prose">{step.note}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  </Catalog97Shell>
);

/** A tool page on the 1376px container. The header and footer widen with it. */
export const WideToolPage = () => (
  <Catalog97Shell wide>
    <section className="c97-band c97-band-tight" data-c97-surface="paper">
      <div className="c97-shell" style={{ display: "grid", gap: "var(--c97-sp-3)" }}>
        <h1 className="c97-display">Snapshot refreshes</h1>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)",
            gap: "var(--c97-sp-3)",
            alignItems: "start",
          }}
        >
          <table className="c97-table">
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Schedule</th>
                <th scope="col" data-align="end">
                  Rows
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>League tables</td>
                <td>Every six hours</td>
                <td data-align="end">20</td>
              </tr>
              <tr>
                <td>Launch manifest</td>
                <td>Daily</td>
                <td data-align="end">46</td>
              </tr>
              <tr>
                <td>Model prices</td>
                <td>Weekly</td>
                <td data-align="end">31</td>
              </tr>
            </tbody>
          </table>
          <div className="c97-panel" style={{ display: "grid", gap: "var(--c97-sp-2)" }}>
            <p className="c97-prose">All three sources refreshed this morning.</p>
            <ModernButton variant="accent">Refresh now</ModernButton>
            <Catalog97Slot surface="stone" ratio="3 / 1" />
          </div>
        </div>
      </div>
    </section>
  </Catalog97Shell>
);
