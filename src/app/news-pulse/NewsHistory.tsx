"use client";

import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useLocalStoragePersistenceStatus } from "@/hooks/useLocalStorageString";
import { SOURCE_META } from "@/lib/news-pulse-sources";
import {
  clusterArticlesByStory,
  type NewsArticle,
} from "@/lib/news-pulse-utils";
import {
  NEWS_HISTORY_DAYS,
  NEWS_LAST_VISIT_KEY,
  newsArticleKey,
  type NewsObservation,
} from "@/lib/newsHistory";
import {
  readBrowserStorageString,
  writeBrowserStorageString,
} from "@/lib/browserStorage";
import {
  DATE_TIME_FORMATTER,
  formatStableDateTime,
} from "@/lib/date-formatters";

const timestamp = (value: string) =>
  formatStableDateTime(DATE_TIME_FORMATTER, new Date(value));

export function NewsHistory({
  history,
  fetchedAt,
}: {
  history: NewsObservation[];
  fetchedAt: string;
}) {
  const [previousVisit, setPreviousVisit] = useState<string | null | undefined>(
    undefined,
  );
  const [onlyNew, setOnlyNew] = useState(false);
  const [visibleCount, setVisibleCount] = useState(12);
  const isVisitKept =
    useLocalStoragePersistenceStatus(NEWS_LAST_VISIT_KEY) === "persistent" && history.length > 0;
  useEffect(() => {
    if (!history.length || !Number.isFinite(Date.parse(fetchedAt))) return;
    const saved = readBrowserStorageString(NEWS_LAST_VISIT_KEY).value;
    if (previousVisit === undefined) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- retain the pre-visit timestamp once after hydration
      setPreviousVisit(
        saved && Number.isFinite(Date.parse(saved)) ? saved : null,
      );
    }
    if (
      !saved ||
      !Number.isFinite(Date.parse(saved)) ||
      Date.parse(saved) < Date.parse(fetchedAt)
    ) {
      writeBrowserStorageString(NEWS_LAST_VISIT_KEY, fetchedAt);
    }
  }, [history.length, fetchedAt, previousVisit]);
  const lookup = useMemo(
    () => new Map(history.map((item) => [newsArticleKey(item), item])),
    [history],
  );
  const changed = (item: NewsObservation) =>
    Boolean(
      previousVisit &&
      item.revisions.some(
        (revision) =>
          Date.parse(revision.observedAt) > Date.parse(previousVisit),
      ),
    );
  const archivedArticles = history.map((item): NewsArticle => ({
    source: item.source,
    sourceName: SOURCE_META[item.source].name,
    sourceColor: SOURCE_META[item.source].color,
    title: item.revisions.at(-1)?.title ?? "",
    link: item.link,
    description: "",
    category: "",
    pubDate: item.firstSeen,
  }));
  const grouped = clusterArticlesByStory(archivedArticles, 100);
  const groupedKeys = new Set(
    grouped.flatMap((cluster) => cluster.articles.map(newsArticleKey)),
  );
  const singles = archivedArticles
    .filter((article) => !groupedKeys.has(newsArticleKey(article)))
    .map((article) => ({
      id: newsArticleKey(article),
      label: article.title,
      representative: article,
      articles: [article],
      sources: { [article.source]: 1 },
      totalCount: 1,
    }));
  const clusters = [...grouped, ...singles];
  const hasChange = (cluster: (typeof clusters)[number]) =>
    cluster.articles.some((article) => {
      const item = lookup.get(newsArticleKey(article));
      return item && changed(item);
    });
  const matching = clusters.filter((cluster) => !onlyNew || hasChange(cluster));
  const shown = matching.slice(0, visibleCount);
  const newCount = clusters.filter(hasChange).length;
  const plural = (count: number, word: string) =>
    `${count} ${word}${count === 1 ? "" : "s"}`;
  return (
    <section
      className="np-section np-history"
      aria-labelledby="np-history-title"
    >
      <div className="np-section-head">
        <h2 id="np-history-title" className="np-section-title">
          How coverage changed
        </h2>
        {previousVisit && (
          <label className="np-history-filter">
            <input
              type="checkbox"
              checked={onlyNew}
              onChange={(event) => setOnlyNew(event.target.checked)}
            />
            Changes since last visit ({newCount})
          </label>
        )}
      </div>
      <p className="np-muted np-small">
        This keeps up to {NEWS_HISTORY_DAYS} days of the headlines this site has
        seen, with related stories grouped by how similar their titles are. The
        feeds are only checked when someone opens or refreshes this page, so the
        times show when the site saw a headline and not when the outlet
        published it.
      </p>
      {previousVisit ? (
        <p className="np-muted np-small">
          Compared with the feed this browser saw on your last visit, which
          was fetched {timestamp(previousVisit)}.
        </p>
      ) : isVisitKept ? (
        <p className="np-muted np-small">
          Your next visit can show what changed since this one.
        </p>
      ) : null}
      {history.length === 0 ? (
        <p className="np-muted">
          History begins with the next successful feed refresh.
        </p>
      ) : shown.length === 0 ? (
        <p className="np-muted">No observed changes since your last visit.</p>
      ) : (
        <ul className="np-history-list">
          {shown.map((cluster) => (
            <li key={cluster.id}>
              <details>
                <summary>
                  <span>{cluster.representative.title}</span>
                  <span className="np-muted np-small">
                    {plural(Object.keys(cluster.sources).length, "outlet")} ·{" "}
                    {plural(cluster.totalCount, "headline")}
                  </span>
                </summary>
                <ol className="np-observations">
                  {cluster.articles
                    .map((article) => lookup.get(newsArticleKey(article)))
                    .filter((item): item is NewsObservation => Boolean(item))
                    .sort(
                      (a, b) =>
                        Date.parse(a.firstSeen) - Date.parse(b.firstSeen),
                    )
                    .map((item) => (
                      <li key={newsArticleKey(item)}>
                        <p className="np-small">
                          {SOURCE_META[item.source].name} · first observed{" "}
                          {timestamp(item.firstSeen)}
                          {changed(item)
                            ? " · new or changed since your last visit"
                            : ""}
                        </p>
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {item.revisions.at(-1)?.title}
                        </a>
                        {item.revisions.length > 1 && (
                          <ul
                            className="np-revisions"
                            aria-label="Observed headline changes"
                          >
                            {item.revisions.map((revision) => (
                              <li
                                key={`${revision.observedAt}-${revision.title}`}
                              >
                                <time dateTime={revision.observedAt}>
                                  {timestamp(revision.observedAt)}
                                </time>{" "}
                                · {revision.title}
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                </ol>
              </details>
            </li>
          ))}
        </ul>
      )}
      {matching.length > visibleCount && (
        <button
          type="button"
          className="np-button"
          onClick={({ currentTarget }) => {
            const list = currentTarget.previousElementSibling;
            flushSync(() => setVisibleCount((count) => count + 12));
            // The last press takes the button away, so focus moves to the first story it added.
            if (!currentTarget.isConnected) list?.querySelectorAll("summary")[visibleCount]?.focus();
          }}
        >
          Show more observed stories
        </button>
      )}
    </section>
  );
}
