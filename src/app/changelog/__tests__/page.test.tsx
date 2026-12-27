import { fireEvent, render, screen, within } from "@testing-library/react";
import { getAllChangelogEntries, getLatestChangelogEntryDate } from "@/lib/changelog";
import ChangelogPage, { generateMetadata } from "../page";

jest.mock("@/lib/changelog", () => ({
  getAllChangelogEntries: jest.fn(),
  getLatestChangelogEntryDate: jest.fn(),
}));

function entry(publishedAt: string) {
  return {
    slug: `release-${publishedAt}`,
    title: `Release ${publishedAt}`,
    summary: `Summary ${publishedAt}`,
    category: "Update",
    tags: ["Tools", "Design", "Data", "Writing"],
    publishedAt,
    html: `<p>Body ${publishedAt}</p>`,
  };
}

const recent = Array.from({ length: 8 }, (_, index) => entry(`2026-10-0${8 - index}`));

beforeEach(() => {
  jest.mocked(getAllChangelogEntries).mockResolvedValue([]);
  jest.mocked(getLatestChangelogEntryDate).mockReturnValue(null);
});

it("keeps an empty log readable without an empty list", async () => {
  render(await ChangelogPage());
  expect(screen.getByText(/No entries yet/)).toBeVisible();
  expect(screen.queryByRole("list")).toBeNull();
});

it("prints all eight newest bodies and limits each row to three tags", async () => {
  jest.mocked(getAllChangelogEntries).mockResolvedValue(recent);
  render(await ChangelogPage());
  const rows = screen.getAllByRole("article");
  expect(rows).toHaveLength(8);
  rows.forEach((row, i) => {
    expect(within(row).getByText(`Body ${recent[i].publishedAt}`)).toBeVisible();
    expect(within(row).getByText("Data")).toBeVisible();
    expect(within(row).queryByText("Writing")).toBeNull();
  });
});

it("groups older entries by UTC month and keeps the summary and permalink outside the fold", async () => {
  jest.mocked(getAllChangelogEntries).mockResolvedValue([
    ...recent, entry("2026-09-30"), entry("2026-09-01"), entry("2026-08-31"),
  ]);
  render(await ChangelogPage());
  expect(screen.getByText("September 2026 · 2 entries")).toBeVisible();
  expect(screen.getByText("August 2026 · 1 entry")).toBeVisible();
  expect(screen.getByText("Body 2026-10-01")).toBeVisible();
  const link = screen.getByRole("link", { name: "Release 2026-09-01" });
  expect(link).toHaveAttribute("href", "/changelog#release-2026-09-01");
  const row = link.closest("article")!;
  expect(row).toHaveAttribute("id", "release-2026-09-01");
  expect(row.querySelector("time")).toHaveAttribute("datetime", "2026-09-01");
  expect(within(row).getByText("Summary 2026-09-01")).toBeVisible();
  const body = within(row).getByText("Body 2026-09-01");
  expect(body).not.toBeVisible();
  fireEvent.click(within(row).getByText("Show the full entry"));
  expect(body).toBeVisible();
  expect(screen.getByText("Body 2026-09-30")).not.toBeVisible();
});

it.each(["2000-01-01", "2099-01-01"])(
  "uses the later interface or entry date in both metadata and JSON-LD for %s",
  async (latest) => {
    const interfaceDate = (await generateMetadata()).other?.["og:updated_time"];
    expect(interfaceDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    jest.mocked(getLatestChangelogEntryDate).mockReturnValue(latest);
    jest.mocked(getAllChangelogEntries).mockResolvedValue([entry(latest)]);
    const expected = latest === "2099-01-01" ? latest : interfaceDate;
    const metadata = await generateMetadata();
    expect(metadata.alternates?.canonical).toBe("/changelog");
    expect(metadata.other?.["og:updated_time"]).toBe(expected);
    const { container } = render(await ChangelogPage());
    const schemas = Array.from(container.querySelectorAll('script[type="application/ld+json"]'),
      (script) => JSON.parse(script.textContent!));
    expect(schemas).toContainEqual(expect.objectContaining({
      "@type": "WebPage", dateModified: expected,
    }));
  }
);
