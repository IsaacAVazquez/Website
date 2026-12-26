import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import { WINE_CELLAR_STORAGE_KEY } from "@/lib/wineCellar";
import { WINE_INVENTORY_KEY } from "@/lib/wineInventory";
import { WineCellarClient } from "../wine-cellar-client";

const tastingForm = () => within(document.getElementById("add-tasting") as HTMLElement);
const logRegion = () => within(screen.getByRole("region", { name: "Tasting log" }));
const wineName = () => screen.getByLabelText("Wine name");
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const press = (name: string) => {
  const button = tastingForm().getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
};

const wine = (id: string, name: string, tastedOn = "2026-06-01") => ({
  id, name, producer: "", vintage: 2020, region: "", varietal: "", type: "red", price: null, rating: 4, notes: "",
  tastedOn, createdAt: "2026-06-01T12:00:00.000Z",
});
const shelfBottle = (id: string, name: string) => ({
  id, name, producer: "", region: "", varietal: "", type: "red", vintage: null, price: null, wishlist: false, quantity: 1,
});
const save = (key: string, value: unknown) => window.localStorage.setItem(key, JSON.stringify(value));
const savedNames = () =>
  (JSON.parse(window.localStorage.getItem(WINE_CELLAR_STORAGE_KEY)!) as { name: string }[]).map((entry) => entry.name).sort();
function saveInAnotherTab(key: string, value: unknown) {
  save(key, value);
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: JSON.stringify(value) }));
  });
}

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
    // The button goes with the filters, so focus moves to the log's heading.
    expect(screen.getByRole("heading", { name: "Tasting log" })).toHaveFocus();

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

  it("keeps the typing when the tasting being edited was deleted in another tab", () => {
    save(WINE_CELLAR_STORAGE_KEY, [wine("wine-1", "Barolo"), wine("wine-2", "Chablis")]);
    render(<WineCellarClient />);
    fireEvent.click(logRegion().getByRole("button", { name: "Edit Barolo" }));
    type(wineName(), "Barolo Riserva");
    saveInAnotherTab(WINE_CELLAR_STORAGE_KEY, [wine("wine-2", "Chablis")]);

    press("Save tasting");
    expect(tastingForm().getByRole("alert")).toHaveTextContent("This tasting is no longer in the log");
    expect(tastingForm().getByRole("button", { name: "Cancel" })).toBeVisible();
    expect(screen.queryByText("Updated Barolo Riserva.")).not.toBeInTheDocument();
    expect(wineName()).toHaveValue("Barolo Riserva");
    // Neither a second Enter nor the second half of a double click puts it back before the line is read.
    expect(tastingForm().getByRole("heading")).toHaveFocus();
    fireEvent.click(tastingForm().getByRole("button", { name: "Add tasting" }), { detail: 2 });
    expect(savedNames()).toEqual(["Chablis"]);
    press("Add tasting");
    expect(savedNames()).toEqual(["Barolo Riserva", "Chablis"]);
    expect(tastingForm().queryByRole("alert")).not.toBeInTheDocument();
  });

  it("logs a separate tasting on the second press when the opened bottle has left the shelf", () => {
    save(WINE_INVENTORY_KEY, [shelfBottle("stock-1", "Rioja")]);
    render(<WineCellarClient />);
    fireEvent.click(screen.getByRole("button", { name: "Open bottle of Rioja" }));
    saveInAnotherTab(WINE_INVENTORY_KEY, []);

    press("Add tasting");
    expect(tastingForm().getByRole("alert")).toHaveTextContent("log it as a separate tasting");
    expect(tastingForm().queryByText(/opens one bottle/)).not.toBeInTheDocument();
    expect(window.localStorage.getItem(WINE_CELLAR_STORAGE_KEY)).toBeNull();
    press("Add tasting");
    expect(savedNames()).toEqual(["Rioja"]);
  });

  it("keeps another tab's change to a field that wasn't touched here", () => {
    save(WINE_CELLAR_STORAGE_KEY, [wine("wine-1", "Barolo")]);
    render(<WineCellarClient />);
    fireEvent.click(logRegion().getByRole("button", { name: "Edit Barolo" }));
    type(wineName(), "Barolo Riserva");
    saveInAnotherTab(WINE_CELLAR_STORAGE_KEY, [{ ...wine("wine-1", "Barolo"), notes: "Tar and roses" }]);
    press("Save tasting");
    expect(JSON.parse(window.localStorage.getItem(WINE_CELLAR_STORAGE_KEY)!)).toEqual([
      expect.objectContaining({ name: "Barolo Riserva", notes: "Tar and roses" }),
    ]);
  });

  it("gives an unsaved tasting back once the one opened over it is saved or canceled", () => {
    save(WINE_CELLAR_STORAGE_KEY, [wine("wine-1", "Barolo")]);
    save(WINE_INVENTORY_KEY, [shelfBottle("stock-1", "Rioja")]);
    render(<WineCellarClient />);
    type(wineName(), "Chinon");
    fireEvent.click(logRegion().getByRole("button", { name: "Edit Barolo" }));
    expect(wineName()).toHaveValue("Barolo");
    expect(tastingForm().getByText(/^The tasting you were typing comes back/)).toBeVisible();
    // Pressing Edit on the tasting that is already open keeps what was typed in it.
    type(wineName(), "Barolo Riserva");
    fireEvent.click(logRegion().getByRole("button", { name: "Edit Barolo" }));
    expect(wineName()).toHaveValue("Barolo Riserva");

    fireEvent.click(screen.getByRole("button", { name: "Open bottle of Rioja" }));
    press("Add tasting");
    expect(wineName()).toHaveValue("Barolo Riserva");
    press("Cancel");
    expect(wineName()).toHaveValue("Chinon");
    expect(tastingForm().queryByText(/^The tasting you were typing/)).not.toBeInTheDocument();
    // Focus is on the form's heading, and a double click is turned away, so nothing saves Chinon by accident.
    expect(tastingForm().getByRole("heading", { name: "Log a bottle" })).toHaveFocus();
    fireEvent.click(tastingForm().getByRole("button", { name: "Add tasting" }), { detail: 2 });
    expect(savedNames()).toEqual(["Barolo", "Rioja"]);
  });

  it("puts each storage warning in a region that was there before its words", () => {
    render(<WineCellarClient />);
    const regions = screen.getAllByRole("status");
    const refuse = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    try {
      type(wineName(), "Barolo");
      press("Add tasting");
      const inventory = within(screen.getByRole("form", { name: "New bottles" }));
      type(inventory.getByLabelText("Name"), "Rioja");
      fireEvent.submit(screen.getByRole("form", { name: "New bottles" }));
    } finally {
      refuse.mockRestore();
      resetBrowserStorageMemory();
    }
    for (const words of [/^Your cellar is available in this tab/, /^Inventory changes last only while/]) {
      expect(regions).toContain(screen.getByText(words).closest("[role=status]"));
    }
    expect(screen.queryByText(/saved in this browser only/)).not.toBeInTheDocument();
  });

  it("asks before deleting a tasting or removing a shelf bottle, and keeps focus nearby", async () => {
    // Newest first, so Barolo is the first line and Chablis the next.
    save(WINE_CELLAR_STORAGE_KEY, [wine("wine-1", "Barolo", "2026-06-07"), wine("wine-2", "Chablis")]);
    save(WINE_INVENTORY_KEY, [shelfBottle("stock-1", "Rioja")]);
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
    // The second half of a double click lands on the confirm button, and it only asks.
    fireEvent.click(screen.getByRole("button", { name: "Confirm remove Rioja from inventory" }), { detail: 2 });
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
    expect(screen.getByText(/^A bottle from the future\./)).toHaveAttribute("role", "status");

    fireEvent.change(vintage, { target: { value: "2018" } });
    expect(screen.queryByText(/bottle from the future/)).not.toBeInTheDocument();
  });

  it("says each save and removal in one status line that is there from the start", () => {
    render(<WineCellarClient />);
    const status = document.querySelector('.sr-only[role="status"]') as HTMLElement;
    expect(status).toBeEmptyDOMElement();
    const log = () => within(screen.getByRole("region", { name: "Tasting log" }));
    const saveTasting = (name: string) => {
      fireEvent.change(screen.getByLabelText("Wine name"), { target: { value: name } });
      fireEvent.click(tastingForm().getByRole("button", { name: /^(Add|Save) tasting$/ }));
    };

    saveTasting("Barolo");
    expect(status).toHaveTextContent("Added Barolo to the log.");
    fireEvent.click(log().getByRole("button", { name: /^Edit/ }));
    saveTasting("Barbaresco");
    expect(status).toHaveTextContent("Updated Barbaresco.");
    fireEvent.click(log().getByRole("button", { name: /^Delete/ }));
    fireEvent.click(log().getByRole("button", { name: /^Confirm delete/ }));
    expect(status).toHaveTextContent("Deleted Barbaresco from the log.");

    const inventory = within(screen.getByRole("region", { name: "Bottle inventory" }));
    fireEvent.click(inventory.getByRole("button", { name: "Wishlist" }));
    fireEvent.change(inventory.getByLabelText("Name"), { target: { value: "Chenin" } });
    fireEvent.click(inventory.getByRole("button", { name: "Save to wishlist" }));
    expect(status).toHaveTextContent("Added Chenin to the wishlist.");
    fireEvent.click(inventory.getByRole("button", { name: "Bought a bottle" }));
    expect(status).toHaveTextContent("Moved Chenin to the shelf.");
    // The row left the wishlist with its button.
    expect(inventory.getByRole("heading", { level: 2 })).toHaveFocus();

    fireEvent.click(inventory.getByRole("button", { name: "Owned bottles" }));
    fireEvent.click(inventory.getByRole("button", { name: "Open bottle of Chenin" }));
    fireEvent.click(tastingForm().getByRole("button", { name: "Add tasting" }));
    expect(status).toHaveTextContent("Added Chenin to the log and took one bottle off the shelf.");
    fireEvent.click(inventory.getByRole("button", { name: "Remove Chenin from inventory" }));
    fireEvent.click(inventory.getByRole("button", { name: "Confirm remove Chenin from inventory" }));
    expect(status).toHaveTextContent("Removed Chenin from the inventory.");
  });

  it("marks an inventory name of only spaces as invalid, so the browser explains the refused save", () => {
    render(<WineCellarClient />);
    const name = within(screen.getByRole("form", { name: "New bottles" })).getByLabelText("Name");
    fireEvent.change(name, { target: { value: "   " } });
    expect(name).toBeInvalid();
    expect(name).toHaveAttribute("title", "Type the wine's name");
  });

  it("puts the rating back when a touch on the slider turns out to be a page scroll", () => {
    render(<WineCellarClient />);
    const rating = screen.getByLabelText("Rating");
    fireEvent.pointerDown(rating);
    fireEvent.change(rating, { target: { value: "1.5" } });
    fireEvent.pointerCancel(rating);
    expect(rating).toHaveValue("4");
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
