import { githubTrendingSnapshot } from "@/data/githubTrendingSnapshot";
import type {
  GitHubTrendingClientSegment,
  GitHubTrendingClientSnapshot,
  GitHubTrendingSegment,
} from "@/types/githubTrending";

const clientSegment = ({ key, label, kind, repoIds }: GitHubTrendingSegment): GitHubTrendingClientSegment => ({
  key,
  label,
  kind,
  repoIds,
});

/**
 * Snapshot view safe to pass to the client component. Strips per-repository
 * build bookkeeping (starHistory, nodeId, watchers, homepageUrl, createdAt,
 * updatedAt), the owner and name that fullName already carries, each
 * segment's query, source link, and counts, the totals the page does not
 * print, the snapshot's source link, and the Agent Build Index's weekly
 * editions, none of which the trending page reads, so they stay out of the
 * payload embedded in every page response.
 */
export async function getGitHubTrendingClientSnapshot(): Promise<GitHubTrendingClientSnapshot> {
  const {
    repositories,
    languages,
    topics,
    totals,
    agentEditions: _agentEditions,
    sourceUrl: _sourceUrl,
    ...rest
  } = githubTrendingSnapshot;
  return {
    ...rest,
    languages: languages.map(clientSegment),
    topics: topics.map(clientSegment),
    totals: {
      repositories: totals.repositories,
      measuredWeeklyDeltaCount: totals.measuredWeeklyDeltaCount,
    },
    repositories: repositories.map(
      ({
        nodeId: _nodeId,
        owner: _owner,
        name: _name,
        homepageUrl: _homepageUrl,
        watchers: _watchers,
        createdAt: _createdAt,
        updatedAt: _updatedAt,
        starHistory: _starHistory,
        ...repo
      }) => repo
    ),
  };
}
