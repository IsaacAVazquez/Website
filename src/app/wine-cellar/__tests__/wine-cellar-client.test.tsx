import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { WINE_CELLAR_STORAGE_KEY } from "@/lib/wineCellar";
import { WINE_INVENTORY_KEY } from "@/lib/wineInventory";
import { WineCellarClient } from "../wine-cellar-client";

const tastingForm = () => within(document.getElementById("add-tasting") as HTMLElement);

describe("WineCellarClient", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders the empty cellar and logs a new bottle", () => {
    render(<WineCellarClient />);

    expect(screen.getByRole("heading", { level: 1, name: "Wine Cellar" })).toBeVisible();
    expect(screen.getByText("Log your first bottle")).toBeVisible();
    // An empty cellar has nothing to search or sort, so the form leads and the filters wait.
    expect(screen.queryByRole("searchbox", { name: "Search wines" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Filter by wine type")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Wine cellar side panel")).toHaveClass("order-first");

    fireEvent.change(screen.getByLabelText("Wine name"), {
      target: { value: "Barolo" },
    });
    fireEvent.change(tastingForm().getByLabelText("Producer"), {
      target: { value: "Producer A" },
    });
    fireEvent.change(tastingForm().getByLabelText("Region"), {
      target: { value: "Piedmont" },
    });
    fireEvent.change(screen.getByLabelText("Varietal / grape"), {
      target: { value: "Nebbiolo" },
    });
    fireEvent.change(screen.getByLabelText("Price (USD)"), {
      target: { value: "70" },
    });
    fireEvent.change(screen.getByLabelText("Rating"), {
      target: { value: "4.5" },
    });
    fireEvent.change(screen.getByLabelText("Tasting notes"), {
      target: { value: "Cherry and tar." },
    });

    fireEvent.click(screen.getByRole("button", { name: /add tasting/i }));

    expect(screen.getAllByText("Barolo")[0]).toBeVisible();
    expect(screen.getAllByText("Piedmont")[0]).toBeVisible();
    // The first bottle brings the filters in and puts the log back ahead of the form.
    expect(screen.getByRole("searchbox", { name: "Search wines" })).toBeVisible();
    expect(screen.getByLabelText("Wine cellar side panel")).not.toHaveClass("order-first");
    expect(window.localStorage.getItem(WINE_CELLAR_STORAGE_KEY)).toContain("Barolo");
  });

  it("moves a wishlist wine onto the shelf and opens it through the tasting form", () => {
    render(<WineCellarClient />);
    fireEvent.click(screen.getByRole("button", { name: "Wishlist" }));
    fireEvent.click(screen.getByText("Add a wine to the wishlist"));
    fireEvent.change(within(screen.getByRole("form", { name: "New wishlist wine" })).getByLabelText("Name"), { target: { value: "Chenin" } });
    fireEvent.click(screen.getByRole("button", { name: "Save to wishlist" }));
    fireEvent.click(screen.getByRole("button", { name: "Bought a bottle" }));
    fireEvent.click(screen.getByRole("button", { name: "Owned bottles" }));
    expect(screen.getByLabelText("Quantity of Chenin")).toHaveValue(1);
    fireEvent.click(screen.getByRole("button", { name: "Open bottle of Chenin" }));
    expect(screen.getByLabelText("Wine name")).toHaveValue("Chenin");
    fireEvent.click(screen.getByRole("button", { name: "Add tasting" }));
    expect(screen.getByLabelText("Quantity of Chenin")).toHaveValue(0);
    expect(within(screen.getByRole("region", { name: "Tasting log" })).getByText("Chenin")).toBeVisible();
    expect(screen.getByRole("button", { name: "Open bottle of Chenin" })).toBeDisabled();
  });

  it("filters, resets, edits, and deletes an existing bottle", () => {
    window.localStorage.setItem(
      WINE_CELLAR_STORAGE_KEY,
      JSON.stringify([
        {
          id: "wine-1",
          name: "Barolo",
          producer: "Producer A",
          vintage: 2019,
          region: "Piedmont",
          varietal: "Nebbiolo",
          type: "red",
          price: 70,
          rating: 4.5,
          notes: "Cherry",
          tastedOn: "2026-06-01",
          createdAt: "2026-06-01T12:00:00.000Z",
        },
        {
          id: "wine-2",
          name: "Chablis",
          producer: "Producer B",
          vintage: 2021,
          region: "Burgundy",
          varietal: "Chardonnay",
          type: "white",
          price: 42,
          rating: 4,
          notes: "Lemon",
          tastedOn: "2026-06-07",
          createdAt: "2026-06-07T12:00:00.000Z",
        },
      ])
    );

    render(<WineCellarClient />);

    // A saved return visit opens on the log with its filters.
    expect(screen.getByLabelText("Filter by wine type")).toBeVisible();
    expect(screen.getByLabelText("Wine cellar side panel")).not.toHaveClass("order-first");

    fireEvent.change(screen.getByRole("searchbox", { name: "Search wines" }), {
      target: { value: "burgundy" },
    });
    const tastingLog = screen.getByRole("region", { name: "Tasting log" });
    expect(within(tastingLog).getByText("Chablis")).toBeVisible();
    expect(within(tastingLog).queryByText("Barolo")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(within(tastingLog).getByText("Barolo")).toBeVisible();

    fireEvent.click(within(tastingLog).getByRole("button", { name: "Edit Barolo" }));
    expect(screen.getByLabelText("Wine name")).toHaveFocus();
    fireEvent.change(screen.getByLabelText("Wine name"), {
      target: { value: "Updated Barolo" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save tasting/i }));
    expect(screen.getAllByText("Updated Barolo")[0]).toBeVisible();

    fireEvent.click(
      within(tastingLog).getByRole("button", { name: "Delete Updated Barolo" })
    );
    fireEvent.click(
      within(tastingLog).getByRole("button", { name: "Confirm delete Updated Barolo" })
    );
    expect(screen.queryByText("Updated Barolo")).not.toBeInTheDocument();
  });

  it("asks before deleting a tasting or removing a shelf bottle, and keeps focus nearby", async () => {
    const tasting = (id: string, name: string, tastedOn: string) => ({
      id,
      name,
      producer: "",
      vintage: 2020,
      region: "",
      varietal: "",
      type: "red",
      price: null,
      rating: 4,
      notes: "",
      tastedOn,
      createdAt: "2026-06-01T12:00:00.000Z",
    });
    // Newest first, so Barolo is the first line and Chablis the next.
    window.localStorage.setItem(
      WINE_CELLAR_STORAGE_KEY,
      JSON.stringify([tasting("wine-1", "Barolo", "2026-06-07"), tasting("wine-2", "Chablis", "2026-06-01")])
    );
    window.localStorage.setItem(
      WINE_INVENTORY_KEY,
      JSON.stringify([
        { id: "stock-1", name: "Rioja", producer: "", region: "", varietal: "", type: "red", vintage: null, price: null, wishlist: false, quantity: 1 },
      ])
    );
    render(<WineCellarClient />);
    const tastingLog = screen.getByRole("region", { name: "Tasting log" });

    // The first press only arms the delete, and Keep it backs out with focus on Delete again.
    fireEvent.click(within(tastingLog).getByRole("button", { name: "Delete Barolo" }));
    expect(within(tastingLog).getByText("Barolo")).toBeVisible();
    fireEvent.click(within(tastingLog).getByRole("button", { name: "Keep it" }));
    expect(within(tastingLog).getByRole("button", { name: "Delete Barolo" })).toHaveFocus();

    // The second press deletes, and focus lands on the next line rather than the page.
    fireEvent.click(within(tastingLog).getByRole("button", { name: "Delete Barolo" }));
    fireEvent.click(within(tastingLog).getByRole("button", { name: "Confirm delete Barolo" }));
    expect(within(tastingLog).queryByText("Barolo")).not.toBeInTheDocument();
    await waitFor(() => expect(within(tastingLog).getByRole("button", { name: "Edit Chablis" })).toHaveFocus());

    // The shelf asks the same way, and the last bottle hands focus to the shelf heading.
    fireEvent.click(screen.getByRole("button", { name: "Remove Rioja from inventory" }));
    expect(screen.getByLabelText("Quantity of Rioja")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm remove Rioja from inventory" }));
    expect(screen.queryByLabelText("Quantity of Rioja")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "On the shelf and on the list" })).toHaveFocus()
    );
  });
  it("names a region in the summary only when the data supports it", () => {
    const bottle = (id: string, region: string) => ({
      id,
      name: `Wine ${id}`,
      producer: "",
      vintage: 2020,
      region,
      varietal: "",
      type: "red",
      price: null,
      rating: 4,
      notes: "",
      tastedOn: "2026-06-01",
      createdAt: "2026-06-01T12:00:00.000Z",
    });
    const cases: Array<[ReturnType<typeof bottle>[], string]> = [
      [[bottle("a", "Tuscany")], "1 bottle logged, rated 4.0 stars, from Tuscany."],
      [[bottle("a", "Tuscany"), bottle("b", "Piedmont")], "2 bottles logged, averaging 4.0 stars, across 2 regions."],
      [
        [bottle("a", "Tuscany"), bottle("b", "Tuscany"), bottle("c", "Piedmont")],
        "3 bottles logged, averaging 4.0 stars, with Tuscany the most logged region.",
      ],
      [[bottle("a", "Tuscany"), bottle("b", "Tuscany")], "2 bottles logged, averaging 4.0 stars, all from Tuscany."],
      [[bottle("a", ""), bottle("b", "")], "2 bottles logged, averaging 4.0 stars."],
    ];
    for (const [entries, sentence] of cases) {
      window.localStorage.setItem(WINE_CELLAR_STORAGE_KEY, JSON.stringify(entries));
      const { unmount } = render(<WineCellarClient />);
      expect(screen.getByText(sentence)).toBeVisible();
      unmount();
    }
  });

  it("notes a vintage from the future while it is typed", () => {
    render(<WineCellarClient />);
    const vintage = tastingForm().getByLabelText("Vintage");
    const nextYear = new Date().getFullYear() + 1;

    fireEvent.change(vintage, { target: { value: String(nextYear) } });
    expect(screen.getByRole("status")).toHaveTextContent("A bottle from the future.");

    fireEvent.change(vintage, { target: { value: "2018" } });
    expect(screen.queryByText(/bottle from the future/)).not.toBeInTheDocument();
  });

  it("explains a missing name inline instead of disabling the button", () => {
    render(<WineCellarClient />);

    const name = screen.getByLabelText("Wine name");
    fireEvent.click(screen.getByRole("button", { name: /add tasting/i }));
    expect(name).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent("Give the bottle a name to log it.");

    fireEvent.change(name, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: /add tasting/i }));

    expect(screen.getByRole("alert")).toHaveTextContent("Give the bottle a name to log it.");
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveFocus();

    fireEvent.change(name, { target: { value: "Chinon" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
