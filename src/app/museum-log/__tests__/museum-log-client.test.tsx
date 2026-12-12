import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { museumSnapshot } from "@/data/museumSnapshot";
import { MuseumLogClient } from "../museum-log-client";
import { DEFAULT_MUSEUM_STATE } from "../museum-log-state";

const mockPush = jest.fn();
const mockReplace = jest.fn();
let currentSearchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  useSearchParams: () => currentSearchParams,
}));

describe("MuseumLogClient", () => {
  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockReplace.mockReset();
    window.localStorage.clear();
  });

  it("renders the catalog and navigates section/filter changes", async () => {
    render(
      <MuseumLogClient
        initialState={DEFAULT_MUSEUM_STATE}
        snapshot={museumSnapshot}
      />
    );

    expect(screen.getByRole("heading", { level: 1, name: "Museum Log" })).toBeVisible();
    expect(screen.getByRole("navigation", { name: "Section navigation" })).toBeVisible();

    expect(screen.getByRole("button", { name: /discover/i, pressed: true })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /journal/i }));
    expect(mockPush).toHaveBeenLastCalledWith("/museum-log?view=journal", {
      scroll: false,
    });

    expect(screen.getByTestId("museum-log-visited")).toHaveTextContent("You’ve visited 0 of the");

    const search = screen.getByRole("searchbox", { name: "Filter museums" });
    fireEvent.change(search, { target: { value: "modern" } });
    expect(screen.getByText("Museum of Modern Art")).toBeVisible();
  });

  it("states no visit count in the server render, since the saved log has not been read yet", () => {
    const html = renderToString(<MuseumLogClient initialState={DEFAULT_MUSEUM_STATE} snapshot={museumSnapshot} />);
    // The sentence's own text. Its data-widest attribute holds figures, for the stylesheet to size it by.
    const sentence = html.match(/data-testid="museum-log-visited"[^>]*>([^<]*)</)?.[1];
    expect(sentence).toBe(`You’ve visited — of the ${museumSnapshot.museums.length}.`);
  });

  it("states no exhibit count in the server render, since the server does not know the visitor's date", () => {
    const html = renderToString(<MuseumLogClient initialState={DEFAULT_MUSEUM_STATE} snapshot={museumSnapshot} />);
    expect(html.match(/data-testid="museum-log-exhibits"[^>]*>([^<]*)</)?.[1]).toBe("");
    expect(html).not.toContain("None lists an exhibit");
  });

  it("keeps em dashes out of the curated copy", () => {
    expect(JSON.stringify(museumSnapshot)).not.toContain("—");
  });

  it("opens a museum detail route from the catalog", () => {
    render(
      <MuseumLogClient
        initialState={DEFAULT_MUSEUM_STATE}
        snapshot={museumSnapshot}
      />
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: /^museum of modern art new york/i })[0]
    );

    expect(mockPush).toHaveBeenLastCalledWith("/museum-log?museum=moma", {
      scroll: false,
    });
  });

  it("gives each view a section heading under the page title", () => {
    render(<MuseumLogClient initialState={DEFAULT_MUSEUM_STATE} snapshot={museumSnapshot} />);
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThan(0);
  });

  it("reads the view from the URL, not from the server's last props", () => {
    // After Back to the bare URL the props still name the view just left.
    render(
      <MuseumLogClient initialState={{ ...DEFAULT_MUSEUM_STATE, view: "journal" }} snapshot={museumSnapshot} />
    );
    expect(document.querySelectorAll("time[datetime]").length).toBe(0);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("prints each journal visit date where a screen reader reaches it", () => {
    currentSearchParams = new URLSearchParams("view=journal");
    render(
      <MuseumLogClient initialState={{ ...DEFAULT_MUSEUM_STATE, view: "journal" }} snapshot={museumSnapshot} />
    );
    const stamps = document.querySelectorAll("time[datetime]");
    expect(stamps.length).toBeGreaterThan(0);
    for (const stamp of stamps) {
      expect(stamp.closest('[aria-hidden="true"]')).toBeNull();
    }
  });
});
