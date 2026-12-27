import { fireEvent, render, screen } from "@testing-library/react";
import { getSnapshotReadouts, type SnapshotReadouts } from "@/lib/catalog97Readouts";
import DashboardsPage from "../page";

jest.mock("@/components/ui/DeferredThemeToggle", () => ({ DeferredThemeToggle: () => null }));
jest.mock("@/constants/caseStudies", () => ({
  getPortfolioProjects: () => [
    { slug: "wine-cellar", title: "Cellar", link: "https://tools.example.com/wine" },
    { slug: "budget-planner", title: "Budget", link: "/fintech-tools/budget-planner" },
    { slug: "draft", title: "Unpublished", link: null },
  ],
  getProjectCardSummary: (project: { title: string }) => `About ${project.title}`,
}));
jest.mock("@/lib/catalog97Readouts", () => ({
  ...jest.requireActual("@/lib/catalog97Readouts"),
  getSnapshotReadouts: jest.fn(),
}));

const empty: SnapshotReadouts = {
  launch: null, premierLeague: null, laLiga: null, transit: null, investments: null,
  cardLines: {}, latestPull: null, pullLog: [],
};

beforeEach(() => {
  jest.mocked(getSnapshotReadouts).mockResolvedValue(empty);
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

it("lists only linked tools in category order in the directory and structured data", async () => {
  const { container } = render(await DashboardsPage());
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("2 instruments");
  expect(screen.queryByText("Unpublished")).toBeNull();
  expect(screen.queryByText("Latest pull")).toBeNull();
  expect(screen.queryByRole("heading", { name: "Pull log" })).toBeNull();
  const budget = screen.getByRole("link", { name: /About Budget/ });
  const cellar = screen.getByRole("link", { name: /About Cellar/ });
  expect(budget).toHaveAttribute("href", "/fintech-tools/budget-planner");
  expect(cellar).toHaveAttribute("href", "https://tools.example.com/wine");
  expect(cellar).toHaveAttribute("target", "_blank");
  expect(cellar).toHaveAccessibleName(/opens in a new tab/);
  expect(budget.compareDocumentPosition(cellar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  const schemas = Array.from(container.querySelectorAll('script[type="application/ld+json"]'),
    (script) => JSON.parse(script.textContent!));
  const directory = schemas.find((schema) => schema["@type"] === "ItemList");
  expect(directory.numberOfItems).toBe(2);
  expect(directory.itemListElement).toEqual([
    expect.objectContaining({ name: "Budget", position: 1, url: "https://isaacvazquez.com/fintech-tools/budget-planner" }),
    expect.objectContaining({ name: "Cellar", position: 2, url: "https://tools.example.com/wine" }),
  ]);
});

it("shows the pull in Pacific time, attaches the readout by route and explains stale prices", async () => {
  const pulledAt = "2026-01-02T01:30:00Z";
  jest.mocked(getSnapshotReadouts).mockResolvedValueOnce({
    ...empty,
    latestPull: pulledAt,
    pullLog: [{ label: "Market data", pulledAt }],
    cardLines: { "/fintech-tools/budget-planner": "Sample readout" },
    investments: {
      cardLine: "", label: "", figure: "", detail: "", source: "", pulledAt,
      staleNote: "Three histories are delayed.",
    },
  });
  render(await DashboardsPage());
  expect(screen.getByText("Latest pull").parentElement).toHaveTextContent("1 Jan, 17:30 PT");
  expect(screen.getByText("Market data").nextElementSibling).toHaveTextContent(/^1 Jan, 17:30$/);
  expect(screen.getByText("Sample readout").closest("a")).toHaveAttribute("href", "/fintech-tools/budget-planner");
  expect(screen.getByText(/Three histories are delayed/)).toBeVisible();
});

it("clears both category and query from an empty result and returns focus to search", async () => {
  render(await DashboardsPage());
  const search = screen.getByRole("searchbox");
  fireEvent.click(screen.getByRole("button", { name: /Lifestyle/ }));
  fireEvent.change(search, { target: { value: "Budget" } });
  expect(screen.getByText("No instruments match that name.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  expect(search).toHaveFocus();
  expect(search).toHaveValue("");
  expect(screen.getByText("About Budget")).toBeVisible();
  expect(screen.getByText("About Cellar")).toBeVisible();
});
