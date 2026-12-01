import type { AgentEdition } from "@/lib/agentEditions";

export type GitHubTrendingSegmentKind = "language" | "topic";

export type GitHubTrendingSortKey = "momentum" | "stars" | "updated";

export type GitHubTrendingStarStatus = "measured" | "partial" | "baseline";

export interface GitHubTrendingStarPoint {
  date: string;
  stars: number;
}

export interface GitHubTrendingRepository {
  id: number;
  nodeId: string;
  name: string;
  fullName: string;
  owner: string;
  description: string | null;
  url: string;
  homepageUrl: string | null;
  primaryLanguage: string | null;
  topics: string[];
  stars: number;
  forks: number;
  openIssues: number;
  watchers: number;
  licenseSpdxId: string | null;
  pushedAt: string;
  createdAt: string;
  updatedAt: string;
  weeklyStars: number;
  weeklyStarsStatus: GitHubTrendingStarStatus;
  weeklyStarsBaselineDate: string | null;
  starHistory: GitHubTrendingStarPoint[];
  matchedSegments: string[];
  trendScore: number;
}

export interface GitHubTrendingSegment {
  key: string;
  label: string;
  kind: GitHubTrendingSegmentKind;
  query: string;
  sourceUrl: string;
  repoIds: number[];
  repoCount: number;
  totalStars: number;
  weeklyStars: number;
  topRepoId: number | null;
}

interface GitHubTrendingSnapshotTotals {
  repositories: number;
  languages: number;
  topics: number;
  totalStars: number;
  weeklyStars: number;
  measuredWeeklyDeltaCount: number;
  partialWeeklyDeltaCount: number;
  baselineCount: number;
}

export interface GitHubTrendingSnapshot {
  agentEditions?: AgentEdition[];
  generatedAt: string;
  windowDays: number;
  activityWindowDays: number;
  sourceLabel: string;
  sourceUrl: string;
  repositories: GitHubTrendingRepository[];
  languages: GitHubTrendingSegment[];
  topics: GitHubTrendingSegment[];
  totals: GitHubTrendingSnapshotTotals;
  sourceStatus?: {
    status: "fresh" | "degraded";
    failedSegments: string[];
    reusedSegments: string[];
  };
}

/**
 * Subset of repository fields the dashboard UI actually renders. The full
 * snapshot keeps build-side bookkeeping (starHistory alone is ~half the
 * serialized payload) that must not be shipped to the browser in the RSC
 * payload — the page passes this trimmed view to the client component.
 */
export type GitHubTrendingClientRepository = Omit<
  GitHubTrendingRepository,
  | "nodeId"
  | "owner"
  | "name"
  | "homepageUrl"
  | "watchers"
  | "createdAt"
  | "updatedAt"
  | "starHistory"
>;

/** The segment fields the dashboard reads; the query, source link, and counts stay build-side. */
export type GitHubTrendingClientSegment = Pick<
  GitHubTrendingSegment,
  "key" | "label" | "kind" | "repoIds"
>;

export interface GitHubTrendingClientSnapshot
  extends Omit<
    GitHubTrendingSnapshot,
    "repositories" | "agentEditions" | "sourceUrl" | "languages" | "topics" | "totals"
  > {
  repositories: GitHubTrendingClientRepository[];
  languages: GitHubTrendingClientSegment[];
  topics: GitHubTrendingClientSegment[];
  totals: Pick<GitHubTrendingSnapshotTotals, "repositories" | "measuredWeeklyDeltaCount">;
}

export interface GitHubTrendingRouteState {
  kind: GitHubTrendingSegmentKind;
  segment: string;
  sort: GitHubTrendingSortKey;
  selectedRepoId: number | null;
}
