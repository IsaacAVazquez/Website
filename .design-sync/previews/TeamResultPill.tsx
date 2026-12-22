import * as React from "react";
import { TeamResultPill } from "isaac-vazquez-portfolio";

export const Results = () => (
  <div style={{ display: "flex", alignItems: "center", gap: "var(--c97-sp-1)" }}>
    <TeamResultPill result="W" />
    <TeamResultPill result="D" />
    <TeamResultPill result="L" />
  </div>
);

const arsenalForm: Array<"W" | "D" | "L"> = ["W", "W", "D", "W", "W"];
const sevillaForm: Array<"W" | "D" | "L"> = ["L", "D", "L", "W", "L"];

export const FormStrip = () => (
  <div style={{ maxWidth: 448, display: "grid", gap: "var(--c97-sp-2)" }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--c97-sp-1)" }}>
      <div>
        <p style={{ margin: 0, fontWeight: 600 }}>
          Arsenal
        </p>
        <p style={{ margin: 0, fontSize: "var(--c97-fs-small)", color: "var(--c97-ink-2)" }}>
          Last five, Premier League
        </p>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {arsenalForm.map((result, i) => (
          <TeamResultPill key={i} result={result} />
        ))}
      </div>
    </div>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--c97-sp-1)" }}>
      <div>
        <p style={{ margin: 0, fontWeight: 600 }}>
          Sevilla
        </p>
        <p style={{ margin: 0, fontSize: "var(--c97-fs-small)", color: "var(--c97-ink-2)" }}>
          Last five, La Liga
        </p>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {sevillaForm.map((result, i) => (
          <TeamResultPill key={i} result={result} />
        ))}
      </div>
    </div>
  </div>
);
