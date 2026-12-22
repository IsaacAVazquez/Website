import * as React from "react";
import { ProjectWorkspace, StorageNotice } from "isaac-vazquez-portfolio";

/** It prints only for "memory-only", when the browser is blocking storage. */
export const StorageBlocked = () => (
  <ProjectWorkspace
    id="tasting-notes"
    title="Tasting notes"
    description="Notes stay in this browser."
  >
    <label className="pw-field">
      Note
      <textarea defaultValue="Bright, a little salty, better on the second night." />
    </label>
    <StorageNotice status="memory-only" />
  </ProjectWorkspace>
);
