// Bundle entry for the Catalog 97 design system artifact.
//
// The repo is a Next.js app with no library build, so this file is the list of
// what ships. A component added here also goes in componentSrcMap in
// .design-sync/config.json, and gen-contracts.mjs then writes its props.

// Has to run before any next/* module (see the comment in that file).
import "./process-shim";
// Site styles before component styles, the order the app loads them in. This is
// why config.json has no cssEntry, which would put them after.
import "./.cache/compiled-globals.css";

// Site frame
export { Catalog97Shell } from "../src/components/catalog97/Catalog97Shell";
export { Catalog97Header } from "../src/components/catalog97/Catalog97Header";
export { Catalog97Slot } from "../src/components/catalog97/Catalog97Primitives";

// Controls
export { ModernButton } from "../src/components/ui/ModernButton";
export { ThemeToggle } from "../src/components/ui/ThemeToggle";
export { SegmentedTabs } from "../src/components/football/SegmentedTabs";

// Page states and saved-record panels
export { RouteLoadingState } from "../src/components/RouteLoadingState";
export { RouteErrorBoundary } from "../src/components/RouteErrorBoundary";
export { ProjectWorkspace, FollowPicker } from "../src/components/ProjectWorkspace";
export { StorageNotice } from "../src/components/StorageNotice";

// Data parts the sports dashboards share
export { InstrumentTape } from "../src/components/editorial/InstrumentTape";
export { CrestAvatar } from "../src/components/football/CrestAvatar";
export { ClubDrawer } from "../src/components/football/ClubDrawer";
export { DetailDrawer } from "../src/components/football/DetailDrawer";
export { EmptyPanel } from "../src/components/football/EmptyPanel";
export { FixtureCard } from "../src/components/football/FixtureCard";
export { FixtureLedgerSection } from "../src/components/football/FixtureLedger";
export { GoalsPulseStrip } from "../src/components/football/GoalsPulseStrip";
export { InfoChip } from "../src/components/football/InfoChip";
export { LeaderLedger } from "../src/components/football/LeaderLedger";
export { LeagueTableBoard } from "../src/components/football/LeagueTableBoard";
export { PointsLadder } from "../src/components/football/PointsLadderChart";
export { ResultsTape } from "../src/components/football/ResultsTape";
export { SeedLadder } from "../src/components/football/SeedLadderPanel";
export { StatFascia } from "../src/components/football/StatFascia";
export { TeamResultPill } from "../src/components/football/TeamResultPill";

// Helpers that shape the data two of these take
export { groupFixturesByMatchday } from "../src/components/football/fixtureLedgerUtils";
export { seedLadder } from "../src/components/football/seedLadder";

// Theme, router, and image stand-ins, plus the token scope
export { Catalog97Provider } from "./preview-support";
