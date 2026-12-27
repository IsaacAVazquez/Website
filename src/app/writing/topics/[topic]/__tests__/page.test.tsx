import { render, screen, within } from "@testing-library/react";
import { getBlogPostPreviewsByTopicSlug, type BlogPostPreview } from "@/lib/blog";
import { BLOG_TOPIC_PAGES } from "@/lib/blog-config";
import WritingTopicPage, { generateMetadata, generateStaticParams } from "../page";

jest.mock("@/lib/blog", () => ({
  ...jest.requireActual("@/lib/blog"),
  getBlogPostPreviewsByTopicSlug: jest.fn(),
}));

const previews = jest.mocked(getBlogPostPreviewsByTopicSlug);
const page = (topic = "pm-workflows") => ({ params: Promise.resolve({ topic }) });
const posts = (count: number): BlogPostPreview[] =>
  Array.from({ length: count }, (_, i) => ({
    slug: `essay-${i + 1}`, title: `Essay ${i + 1}`, excerpt: "Notes on discovery.",
    publishedAt: "2026-08-01", category: "Product Management", tags: [],
    readingTime: "4 min read", wordCount: 800, coverImage: "/cover.jpg",
  }));

beforeEach(() => previews.mockReset());

it("builds every configured topic and returns a noindex 404 for unknown topics", async () => {
  expect(generateStaticParams()).toEqual(BLOG_TOPIC_PAGES.map(({ slug }) => ({ topic: slug })));
  const missing = page("unknown-topic");
  expect((await generateMetadata(missing)).robots).toMatchObject({ index: false });
  await expect(WritingTopicPage(missing)).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  expect(previews).not.toHaveBeenCalled();
});

it("links back to the full archive for an empty topic and only offers other topics below", async () => {
  previews.mockReturnValue([]);
  render(await WritingTopicPage(page()));
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("PM Workflows");
  expect(screen.getByRole("link", { name: "full archive" })).toHaveAttribute("href", "/writing");
  const others = within(screen.getByRole("region", { name: "Other writing topics" }));
  expect(others.queryByRole("link", { name: "PM Workflows" })).toBeNull();
  expect(others.getByRole("link", { name: "Agentic AI" })).toHaveAttribute("href", "/writing/topics/agentic-ai");
});

it("shows exactly thirty articles without an empty disclosure", async () => {
  previews.mockReturnValue(posts(30));
  render(await WritingTopicPage(page()));
  expect(previews).toHaveBeenCalledWith("pm-workflows");
  expect(screen.getAllByRole("article")).toHaveLength(30);
  expect(screen.queryByRole("group")).toBeNull();
});

it("includes folded articles in links, structured data and the page's modification date", async () => {
  const list = posts(32);
  list[31].updatedAt = "2026-12-01";
  previews.mockReturnValue(list);
  const metadata = await generateMetadata(page());
  expect(metadata.alternates?.canonical).toBe("/writing/topics/pm-workflows");
  expect(metadata.other?.["og:updated_time"]).toBe("2026-12-01");

  const { container } = render(await WritingTopicPage(page()));
  const fold = screen.getByRole("group");
  expect(fold).not.toHaveAttribute("open");
  expect(within(fold).getByText("Show the other 2 articles")).toBeVisible();
  const links = Array.from(container.querySelectorAll("article a"), (link) => link.getAttribute("href"));
  expect(links).toEqual(list.map(({ slug }) => `/writing/${slug}`));
  expect(within(fold).getByText("Essay 31")).not.toBeVisible();
  expect(screen.getByText("Essay 30")).toBeVisible();

  const schemas = Array.from(container.querySelectorAll('script[type="application/ld+json"]'),
    (script) => JSON.parse(script.textContent!));
  const archive = schemas.find((schema) => schema["@type"] === "ItemList");
  expect(archive.numberOfItems).toBe(32);
  expect(archive.itemListElement[31]).toMatchObject({
    name: "Essay 32", position: 32, url: "https://isaacvazquez.com/writing/essay-32",
  });
});
