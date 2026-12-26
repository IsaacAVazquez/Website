import { fireEvent, render, screen, within } from "@testing-library/react";
import { NewsHistory } from "../NewsHistory";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import { NEWS_LAST_VISIT_KEY, observeNews } from "@/lib/newsHistory";
import type { NewsArticle } from "@/lib/news-pulse-utils";

const stories = (count: number) =>
  observeNews(
    [],
    Array.from({ length: count }, (_, index): NewsArticle => ({ source: "bbc", sourceName: "BBC", sourceColor: "", title: `Story ${index}`, link: `https://example.org/${index}`, description: "", pubDate: "", category: "" })),
    "2026-10-23T10:00:00Z",
  );

afterEach(() => {
  jest.restoreAllMocks();
  resetBrowserStorageMemory();
});

it("moves focus to the first story that the last Show more adds", () => {
  render(<NewsHistory history={stories(14)} fetchedAt="2026-10-23T10:00:00Z" />);
  // jsdom never focuses a summary, so the call is what this can see.
  const focus = jest.spyOn(HTMLElement.prototype, "focus");
  fireEvent.click(screen.getByRole("button", { name: "Show more observed stories" }));
  expect(screen.queryByRole("button", { name: "Show more observed stories" })).not.toBeInTheDocument();
  expect(focus.mock.contexts).toEqual([
    screen.getByText("Story 12", { selector: "summary span" }).closest("summary"),
  ]);
});

it("promises a comparison only when the browser keeps the visit", () => {
  localStorage.clear();
  const { unmount } = render(<NewsHistory history={stories(1)} fetchedAt="2026-10-23T10:00:00Z" />);
  expect(screen.getByText(/Your next visit can show what changed/)).toBeVisible();
  unmount();

  localStorage.clear();
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  const { rerender } = render(<NewsHistory history={stories(1)} fetchedAt="2026-10-23T10:00:00Z" />);
  expect(screen.queryByText(/Your next visit can show what changed/)).not.toBeInTheDocument();

  // The visit is kept again, but no story has been, so there is nothing to compare with.
  jest.restoreAllMocks();
  resetBrowserStorageMemory();
  rerender(<NewsHistory history={[]} fetchedAt="2026-10-23T10:05:00Z" />);
  expect(screen.queryByText(/Your next visit can show what changed/)).not.toBeInTheDocument();
});

it("compares with the previous visit while retaining the baseline through a refresh", () => {
  localStorage.clear();
  localStorage.setItem(NEWS_LAST_VISIT_KEY, "2026-10-23T09:30:00Z");
  const article: NewsArticle = { source: "bbc", sourceName: "BBC", sourceColor: "", title: "Historic bridge opens in London", link: "https://example.org/bridge", description: "", pubDate: "", category: "" };
  const initial = observeNews([], [article], "2026-10-23T09:00:00Z");
  const history = observeNews(initial, [{ ...article, title: "Historic bridge opens in London today" }], "2026-10-23T10:00:00Z");
  const { rerender } = render(<NewsHistory history={history} fetchedAt="2026-10-23T10:00:00Z" />);
  expect(screen.getByLabelText("Changes since last visit (1)")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Changes since last visit (1)"));
  fireEvent.click(screen.getByText("Historic bridge opens in London today", { selector: "summary span" }));
  const changes = screen.getByRole("list", { name: "Observed headline changes" });
  expect(within(changes).getByText(/Historic bridge opens in London$/)).toBeInTheDocument();
  expect(localStorage.getItem(NEWS_LAST_VISIT_KEY)).toBe("2026-10-23T10:00:00Z");
  rerender(<NewsHistory history={history} fetchedAt="2026-10-23T10:05:00Z" />);
  expect(screen.getByLabelText("Changes since last visit (1)")).toBeInTheDocument();
});
