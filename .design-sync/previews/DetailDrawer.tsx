import * as React from "react";
import { CrestAvatar, DetailDrawer, TeamResultPill } from "isaac-vazquez-portfolio";

const noop = () => {};

/**
 * The drawer is position: fixed. A transformed ancestor becomes its containing
 * block, which keeps the open state inside this frame. A page doesn't need it.
 */
function Frame({ height, children }: { height: number; children: React.ReactNode }) {
  return (
    <div style={{ position: "relative", height, overflow: "hidden", transform: "translateZ(0)" }}>
      {children}
    </div>
  );
}

const stats = [
  ["Win %", ".724"],
  ["GB", "0"],
  ["L10", "9-1"],
  ["Streak", "W9"],
  ["PF/g", "113.8"],
  ["PA/g", "104.5"],
];

export const OpenTeamDetail = () => (
  <Frame height={640}>
    <DetailDrawer
      open
      title="Boston Celtics"
      lead={<CrestAvatar crest={null} name="Boston Celtics" size="md" />}
      onClose={noop}
      resetKey="bos"
    >
      <p className="dd-tags">
        <span>Playoff seed</span>
        <span>Seed 1</span>
        <span>21-8</span>
        <span>53 left</span>
      </p>
      <dl className="dd-stats dd-section">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="dd-section">
        <p className="dd-label">Form</p>
        <div className="dd-form">
          {(["W", "W", "W", "W", "W"] as const).map((result, i) => (
            <TeamResultPill key={i} result={result} />
          ))}
        </div>
      </div>
      <p className="dd-note">
        Boston has won nine in a row and sits a game and a half ahead of the second seed.
      </p>
    </DetailDrawer>
  </Frame>
);
