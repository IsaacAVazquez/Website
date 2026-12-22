import * as React from "react";
import { InfoChip } from "isaac-vazquez-portfolio";

export const MatchTags = () => (
  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--c97-sp-1)" }}>
    <InfoChip label="Matchday 37" />
    <InfoChip label="Emirates Stadium" />
    <InfoChip label="Attendance 60,384" />
    <InfoChip label="Sold out" />
  </div>
);

export const VenueList = () => (
  <div style={{ maxWidth: 448 }}>
    <p className="c97-kicker">Group A venues</p>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--c97-sp-1)", marginTop: "var(--c97-sp-1)" }}>
      <InfoChip label="Estadio Azteca · Mexico City" />
      <InfoChip label="Estadio Akron · Guadalajara" />
      <InfoChip label="Estadio BBVA · Monterrey" />
    </div>
  </div>
);
