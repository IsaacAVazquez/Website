import * as React from "react";
import { Catalog97Slot } from "isaac-vazquez-portfolio";

// A drawn stand-in for a photograph. Pass a real image URL in a page.
const landscape =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect width="600" height="400" fill="#c9b79a"/><circle cx="430" cy="120" r="54" fill="#edb722"/><path d="M0 290 L150 170 L270 260 L390 150 L600 300 V400 H0z" fill="#6b5a46"/><path d="M0 330 C140 290 300 370 600 310 V400 H0z" fill="#2b211a"/></svg>`,
  );

export const WithPhotograph = () => (
  <div style={{ maxWidth: 380 }}>
    <Catalog97Slot
      surface="stone"
      ratio="3 / 2"
      src={landscape}
      alt="A low sun over a line of hills"
      caption="The ridge at the end of the trail, October"
    />
  </div>
);

export const OnTheOffset = () => (
  <div style={{ maxWidth: 280, padding: "0 var(--c97-sp-1) var(--c97-sp-1) 0" }}>
    <Catalog97Slot
      surface="ink-peach"
      ratio="1 / 1"
      src={landscape}
      alt="A low sun over a line of hills"
      offset
    />
  </div>
);

/** With no picture yet, the slot prints its flat field and a halftone. */
export const EmptyFields = () => (
  <div
    style={{
      display: "grid",
      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
      gap: "var(--c97-sp-2)",
      maxWidth: 480,
    }}
  >
    <Catalog97Slot surface="stone" ratio="4 / 5" caption="Stone" />
    <Catalog97Slot surface="ink-vermilion" ratio="4 / 5" caption="Vermilion" />
    <Catalog97Slot surface="ink-peach" ratio="4 / 5" caption="Peach" />
  </div>
);
