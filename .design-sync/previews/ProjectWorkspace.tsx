import * as React from "react";
import { FollowPicker, ProjectWorkspace, StorageNotice } from "isaac-vazquez-portfolio";

const noop = () => {};

export const SavedPlan = () => (
  <ProjectWorkspace
    id="saved-plan"
    title="Saved plans"
    description="Name a set of inputs to come back to it later. Plans stay in this browser."
  >
    <div className="pw-fields">
      <label className="pw-field">
        Plan name
        <input type="text" defaultValue="Retire at 60, lower spending" />
      </label>
      <label className="pw-field">
        Compare with
        <select defaultValue="base">
          <option value="base">Base plan</option>
          <option value="early">Retire at 55</option>
        </select>
      </label>
    </div>
    <div className="pw-actions">
      <button type="button" className="pw-primary">
        Save plan
      </button>
      <button type="button">Export</button>
      <button type="button" disabled>
        Delete
      </button>
    </div>
  </ProjectWorkspace>
);

export const FollowedPlayers = () => (
  <ProjectWorkspace
    id="followed-players"
    title="Players you follow"
    description="Follow up to 20 players. A player missing from this tournament stays followed."
  >
    <FollowPicker
      label="Add a player"
      options={[
        { id: "scheffler", name: "Scottie Scheffler" },
        { id: "mcilroy", name: "Rory McIlroy" },
        { id: "morikawa", name: "Collin Morikawa" },
      ]}
      ids={["scheffler", "morikawa"]}
      onToggle={noop}
    />
    <StorageNotice status="memory-only" />
  </ProjectWorkspace>
);
