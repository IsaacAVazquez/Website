import * as React from "react";
import { FollowPicker, ProjectWorkspace } from "isaac-vazquez-portfolio";

const races = [
  { id: "ga-sen", name: "Georgia Senate" },
  { id: "me-sen", name: "Maine Senate" },
  { id: "nc-sen", name: "North Carolina Senate" },
  { id: "az-gov", name: "Arizona governor" },
];

/** The picker takes its field and button styles from ProjectWorkspace. */
export const WithFollowedRaces = () => {
  const [ids, setIds] = React.useState(["me-sen", "az-gov"]);
  return (
    <ProjectWorkspace
      id="followed-races"
      title="Races you follow"
      description="The latest polls for these races print first."
    >
      <FollowPicker
        label="Add a race"
        options={races}
        ids={ids}
        onToggle={(id) =>
          setIds((now) => (now.includes(id) ? now.filter((item) => item !== id) : [...now, id]))
        }
      />
    </ProjectWorkspace>
  );
};

export const NothingFollowed = () => (
  <ProjectWorkspace
    id="followed-races-empty"
    title="Races you follow"
    description="Pick a race to keep it at the top of the page."
  >
    <FollowPicker label="Add a race" options={races} ids={[]} onToggle={() => {}} />
  </ProjectWorkspace>
);
