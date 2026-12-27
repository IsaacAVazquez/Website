import { observeNews, parseNewsHistory, newsArticleKey } from "@/lib/newsHistory";
import type { NewsArticle } from "@/lib/news-pulse-utils";

const article: NewsArticle = { source: "bbc", sourceName: "BBC", sourceColor: "", link: "https://example.org/story", title: "Initial headline", description: "", pubDate: "2026-10-23T08:00:00Z", category: "" };

it("records first observation and a title revision without inventing a publication time", () => {
  const first = observeNews([], [article], "2026-10-23T09:00:00Z");
  const second = observeNews(first, [{ ...article, title: "Updated headline" }], "2026-10-23T10:00:00Z");
  expect(second).toHaveLength(1);
  expect(second[0]).toMatchObject({ firstSeen: "2026-10-23T09:00:00Z", lastSeen: "2026-10-23T10:00:00Z" });
  expect(second[0].revisions.map(item => item.title)).toEqual(["Initial headline", "Updated headline"]);
  expect(observeNews(second, [{ ...article, title: "Updated headline" }], "2026-10-23T11:00:00Z")[0].revisions).toHaveLength(2);
  const updated = { ...article, title: "Updated headline" };
  expect(newsArticleKey(article)).toBe(newsArticleKey(updated));
});

it("ages out observations, keeps separate outlets, and rejects unsafe restored records", () => {
  const first = observeNews([], [article, { ...article, source: "nyt" }], "2026-10-01T09:00:00Z");
  expect(first).toHaveLength(2);
  expect(observeNews(first, [], "2026-10-23T09:00:00Z")).toEqual([]);
  expect(parseNewsHistory([{ ...first[0], link: "javascript:alert(1)" }, null, { ...first[0], source: "constructor" }])).toEqual([]);
});

it("does not record a new revision each time it sees the same headline longer than the stored 600 characters", () => {
  const long = { ...article, title: "A".repeat(700) };
  const first = observeNews([], [long], "2026-10-23T09:00:00Z");
  const second = observeNews(first, [long], "2026-10-23T10:00:00Z");
  expect(second[0].revisions).toHaveLength(1);
  expect(second[0].revisions[0].title).toHaveLength(600);
});

describe("restoring news history", () => {
  const firstSeen = "2026-10-01T00:00:00Z";
  const lastSeen = "2026-10-01T12:00:00Z";
  const entry = {
    source: article.source, link: article.link, firstSeen, lastSeen,
    revisions: [{ title: article.title, observedAt: firstSeen }],
  };

  it.each([
    { link: 12 },
    { link: "https://example.org/" + "a".repeat(2000) },
    { firstSeen: "invalid" },
    { lastSeen: null },
    { firstSeen: lastSeen, lastSeen: firstSeen },
    { revisions: {} },
    { revisions: [{ title: "   ", observedAt: firstSeen }] },
  ])("rejects malformed fields without masking a later valid copy: %j", (invalid) => {
    expect(parseNewsHistory([{ ...entry, ...invalid }, entry])).toEqual([entry]);
  });

  it("keeps both time boundaries, sorts revisions and skips malformed or out-of-window updates", () => {
    const revisions = [
      { title: "  Final   ", observedAt: lastSeen },
      { title: "Earlier", observedAt: "2026-09-30T23:59:59Z" },
      { title: "Later", observedAt: "2026-10-01T12:00:01Z" },
      { title: "Unknown", observedAt: "not a date" },
      { title: null, observedAt: lastSeen },
      null,
      { title: "x".repeat(610), observedAt: firstSeen },
    ];
    expect(parseNewsHistory([{ ...entry, revisions }])[0].revisions).toEqual([
      { title: "x".repeat(600), observedAt: firstSeen },
      { title: "Final", observedAt: lastSeen },
    ]);
    expect(revisions[0]?.title).toBe("  Final   ");
  });

  it("deduplicates only within an outlet and keeps the first valid observation", () => {
    const duplicate = { ...entry, revisions: [{ title: "Duplicate", observedAt: lastSeen }] };
    const other = { ...entry, source: "nyt" };
    expect(parseNewsHistory([entry, duplicate, other])).toEqual([entry, other]);
    expect(parseNewsHistory({ articles: [entry] })).toEqual([]);
  });

  it("retains the newest eight revisions through a save and restore cycle", () => {
    const revisions = Array.from({ length: 10 }, (_, hour) => ({
      title: `Update ${hour}`, observedAt: `2026-10-01T0${hour}:00:00Z`,
    }));
    const [restored] = parseNewsHistory([{ ...entry, revisions: [...revisions].reverse() }]);
    expect(restored.revisions).toEqual(revisions.slice(2));
    const next = observeNews([restored], [article], "2026-10-01T13:00:00Z");
    expect(next[0].revisions.map((revision) => revision.title)).toEqual([
      ...revisions.slice(3).map((revision) => revision.title), article.title,
    ]);
    expect(restored.revisions).toEqual(revisions.slice(2));
  });

  it("expires a story only after seven full days since the last observation", () => {
    expect(observeNews([entry], [], "2026-10-08T12:00:00Z")).toEqual([entry]);
    expect(observeNews([entry], [], "2026-10-08T12:00:00.001Z")).toEqual([]);
  });

  it("ignores delayed, duplicate and undated fetches even if the title differs", () => {
    for (const instant of [firstSeen, lastSeen, "invalid"]) {
      expect(observeNews([entry], [{ ...article, title: "Older headline" }], instant)).toEqual([entry]);
    }
  });

  it("skips empty headlines and unsupported links without dropping valid stories", () => {
    const history = observeNews([], [
      { ...article, title: "   " },
      { ...article, link: "file:///news" },
      article,
    ], firstSeen);
    expect(history).toEqual([{ ...entry, lastSeen: firstSeen }]);
  });

  it("evicts the oldest item when a new story arrives at the 600-story limit", () => {
    const full = Array.from({ length: 600 }, (_, i) => ({ ...entry, link: `${entry.link}/${i}` }));
    full[0].lastSeen = firstSeen;
    const updated = observeNews(full, [article], "2026-10-01T14:00:00Z");
    expect(updated).toHaveLength(600);
    expect(updated[0].link).toBe(article.link);
    expect(updated).not.toContainEqual(full[0]);
    expect(parseNewsHistory([...updated, full[0]])).toEqual(updated);
  });
});
