import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import { RecipeFinderClient } from "../recipe-finder-client";

const PANTRY_KEY = "recipe-finder:pantry:v1";

describe("RecipeFinderClient", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetBrowserStorageMemory();
  });

  it("restores only clean strings from a damaged store and picks up another tab's pantry", () => {
    window.localStorage.setItem(PANTRY_KEY, JSON.stringify(["  Egg ", 7, "", "egg", "x".repeat(80)]));
    render(<RecipeFinderClient />);

    expect(screen.getByRole("button", { name: "Remove egg" })).toBeVisible();
    expect(screen.getByRole("button", { name: `Remove ${"x".repeat(60)}` })).toBeVisible();
    expect(screen.getAllByRole("button", { name: /^Remove / })).toHaveLength(2);

    const payload = JSON.stringify(["lemon"]);
    window.localStorage.setItem(PANTRY_KEY, payload);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: PANTRY_KEY, newValue: payload }));
    });
    expect(screen.getByRole("button", { name: "Remove lemon" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Remove egg" })).not.toBeInTheDocument();
  });

  it("renders the searchable recipe workspace and default recipe count", () => {
    render(<RecipeFinderClient />);

    expect(screen.getByRole("heading", { level: 1, name: "Recipe Finder" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: /all recipes/i, pressed: true }),
    ).toBeVisible();
    expect(screen.getByLabelText("Matching recipes")).toBeVisible();
    expect(
      screen.getByRole("status", { name: "Recipe results" }),
    ).toHaveTextContent(/^\d+ of \d+ recipes$/);
  });

  it("adds, persists, removes, and clears pantry ingredients", () => {
    render(<RecipeFinderClient />);

    fireEvent.change(screen.getByLabelText("Add an ingredient"), {
      target: { value: "Tomato" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add ingredient" }));

    expect(screen.getByRole("button", { name: "Remove tomato" })).toBeVisible();
    expect(window.localStorage.getItem("recipe-finder:pantry:v1")).toBe(
      JSON.stringify(["tomato"])
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove tomato" }));
    expect(screen.queryByRole("button", { name: "Remove tomato" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^\+ chicken breast$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^\+ rice$/i }));
    expect(screen.getByLabelText("Pantry ingredients")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /clear/i }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm clear the pantry" }));
    expect(screen.queryByLabelText("Pantry ingredients")).not.toBeInTheDocument();
  });

  // Queried inside the shelf, since finding a button by name across every recipe card is slow.
  const shelf = () => within(document.querySelector(".rf-shelf") as HTMLElement);
  const press = (name: string | RegExp) => {
    const button = shelf().getByRole("button", { name });
    button.focus();
    fireEvent.click(button);
  };
  const savedPantry = () => JSON.parse(window.localStorage.getItem(PANTRY_KEY)!);

  it("splits pasted ingredient lists and keeps input focus after pantry actions", () => {
    render(<RecipeFinderClient />);
    const input = shelf().getByLabelText("Add an ingredient");
    fireEvent.change(input, { target: { value: "Chicken, lemon, CHICKEN, , " } });
    press("Add ingredient");
    expect(savedPantry()).toEqual(["chicken", "lemon"]);
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: "tom" } });
    press("tomato");
    expect(shelf().getByRole("button", { name: "Remove tomato" })).toBeVisible();
    expect(input).toHaveFocus();
    press("Remove tomato");
    expect(input).toHaveFocus();
    // One press asks, and only the second clears.
    press("Clear the pantry");
    expect(shelf().getByLabelText("Pantry ingredients")).toBeVisible();
    press("Keep them");
    expect(shelf().getByRole("button", { name: "Clear the pantry" })).toHaveFocus();
    press("Clear the pantry");
    press("Confirm clear the pantry");
    expect(input).toHaveFocus();
    expect(shelf().queryByLabelText("Pantry ingredients")).not.toBeInTheDocument();
  });

  it("takes removed pantry items back one at a time, the latest first", () => {
    window.localStorage.setItem(PANTRY_KEY, JSON.stringify(["egg", "my chili oil", "rice"]));
    render(<RecipeFinderClient />);
    press("Remove my chili oil");
    press("Remove rice");
    expect(shelf().getByText(/^Removed rice\./).closest("[role=status]")).toBeVisible();

    press("Undo removing rice");
    expect(savedPantry()).toEqual(["egg", "rice"]);
    press("Undo removing my chili oil");
    expect(savedPantry()).toEqual(["egg", "rice", "my chili oil"]);
    // Undo went with the last item.
    expect(shelf().getByLabelText("Add an ingredient")).toHaveFocus();
    expect(shelf().queryByText(/^Removed/)).not.toBeInTheDocument();
  });

  it("adds nothing when the second half of a double click on Undo lands on a quick add", () => {
    window.localStorage.setItem(PANTRY_KEY, JSON.stringify(["saffron", "leek", "miso"]));
    render(<RecipeFinderClient />);
    press("Remove leek");
    press("Undo removing leek");
    fireEvent.click(shelf().getByRole("button", { name: "+ chicken breast" }), { detail: 2 });
    expect(savedPantry()).toEqual(["saffron", "miso", "leek"]);
  });

  it("offers no Undo for an item that is back already, or once the pantry is cleared", () => {
    window.localStorage.setItem(PANTRY_KEY, JSON.stringify(["egg", "rice"]));
    render(<RecipeFinderClient />);
    press("Remove egg");
    press(/^\+ egg$/);
    expect(shelf().queryByRole("button", { name: /^Undo/ })).not.toBeInTheDocument();
    press("Remove egg");
    press("Clear the pantry");
    // The second half of a double click lands on the confirm button, and it only asks.
    fireEvent.click(shelf().getByRole("button", { name: "Confirm clear the pantry" }), { detail: 2 });
    expect(savedPantry()).toEqual(["rice"]);
    press("Confirm clear the pantry");
    expect(shelf().queryByRole("button", { name: /^Undo/ })).not.toBeInTheDocument();
  });

  it("moves focus to the next card when unsaving takes a card out of the saved list", () => {
    window.localStorage.setItem(
      "recipe-finder-plan-v1",
      JSON.stringify({ favorites: ["fluffy-pancakes", "shakshuka"], meals: [] }),
    );
    render(<RecipeFinderClient />);
    fireEvent.click(screen.getByLabelText(/^Saved recipes only/));
    const cards = within(screen.getByLabelText("Matching recipes"));
    fireEvent.click(cards.getAllByRole("button", { name: /^Saved: / })[0]!);
    const left = cards.getAllByRole("article");
    expect(left).toHaveLength(1);
    expect(left[0]).toContainElement(document.activeElement as HTMLElement);

    // The last card hands focus to the count.
    fireEvent.click(cards.getByRole("button", { name: /^Saved: / }));
    expect(screen.getByRole("status", { name: "Recipe results" })).toHaveFocus();
  });

  it("keeps the next saved recipe when the second half of a double click on Saved lands on it", () => {
    window.localStorage.setItem(
      "recipe-finder-plan-v1",
      JSON.stringify({ favorites: ["fluffy-pancakes", "shakshuka"], meals: [] }),
    );
    render(<RecipeFinderClient />);
    fireEvent.click(screen.getByLabelText(/^Saved recipes only/));
    const cards = within(screen.getByLabelText("Matching recipes"));
    fireEvent.click(cards.getAllByRole("button", { name: /^Saved: / })[0]!, { detail: 1 });
    fireEvent.click(cards.getByRole("button", { name: /^Saved: / }), { detail: 2 });
    expect(JSON.parse(window.localStorage.getItem("recipe-finder-plan-v1")!).favorites).toHaveLength(1);
  });

  it("filters by search, view, meal, diet, and opens recipe detail", () => {
    render(<RecipeFinderClient />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search recipes" }), {
      target: { value: "chicken" },
    });
    expect(screen.getByLabelText("Matching recipes")).toHaveTextContent(/chicken/i);

    fireEvent.click(screen.getByRole("button", { name: /quick wins/i }));
    expect(screen.getByRole("button", { name: /quick wins/i, pressed: true })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /dinner/i }));
    expect(screen.getByRole("button", { name: /dinner/i, pressed: true })).toBeVisible();

    fireEvent.change(screen.getByLabelText("Filter by diet"), {
      target: { value: "high-protein" },
    });

    fireEvent.click(screen.getByRole("button", { name: /vegetarian/i }));
    expect(screen.getByLabelText("Filter by diet")).toBeDisabled();
    expect(
      screen.getByText(/Vegetarian view is active/i)
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /all recipes/i }));
    const firstRecipeButton = within(screen.getByLabelText("Matching recipes")).getAllByRole(
      "button"
    )[0];
    fireEvent.click(firstRecipeButton);
    expect(firstRecipeButton).toHaveAttribute("aria-expanded", "true");
  });

  it("prints each recipe card once, so its steps toggle controls one unique panel", () => {
    window.localStorage.setItem("recipe-finder:pantry:v1", JSON.stringify(["egg", "spinach", "tomato", "onion"]));
    const { container } = render(<RecipeFinderClient />);

    const ids = [...container.querySelectorAll("[id]")].map((node) => node.id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);

    const titles = [...container.querySelectorAll("article h3")].map((node) => node.textContent);
    expect(titles.filter((title, index) => titles.indexOf(title) !== index)).toEqual([]);
  });

  // The summary line's count has to agree with the lines the opened card ticks.
  function expectFirstCardCountMatchesItsDetail() {
    const list = screen.getByLabelText("Matching recipes");
    // A compact match prints no ingredient list until it is selected.
    expect(within(list).queryByRole("list")).not.toBeInTheDocument();

    const card = within(list).getAllByRole("article")[0];
    const title = within(card).getByRole("heading", { level: 3 }).textContent;
    const summary = within(card).getByText(/^(Missing \d+ of \d+ ingredients|You have every ingredient)$/).textContent!;
    const [need, total] = summary.startsWith("Missing") ? summary.match(/\d+/g)!.map(Number) : [0, null];

    fireEvent.click(within(card).getByRole("button", { name: "Ingredients and steps" }));
    const ingredients = within(card).getByLabelText(`Ingredients for ${title}`);
    expect(ingredients.querySelectorAll('[data-have="false"]')).toHaveLength(need as number);
    if (total !== null) expect(ingredients.querySelectorAll("li")).toHaveLength(total);
    // Only the selected recipe prints its ingredients and its steps.
    expect(within(list).getAllByRole("list")).toHaveLength(2);

    fireEvent.click(within(card).getByRole("button", { name: "Hide ingredients and steps" }));
    expect(within(list).queryByRole("list")).not.toBeInTheDocument();
    return need as number;
  }

  it("lists compact matches on a first visit and opens the selected recipe in place", () => {
    render(<RecipeFinderClient />);
    expect(expectFirstCardCountMatchesItsDetail()).toBeGreaterThan(0);
  });

  it("counts missing ingredients against a saved pantry on a return visit", () => {
    window.localStorage.setItem("recipe-finder:pantry:v1", JSON.stringify(["egg", "spinach", "tomato", "onion"]));
    render(<RecipeFinderClient />);
    expect(screen.getByRole("button", { name: "Remove spinach" })).toBeVisible();
    expectFirstCardCountMatchesItsDetail();
  });

  it("prompts for pantry items when the pantry view has nothing to suggest", () => {
    render(<RecipeFinderClient />);

    fireEvent.click(screen.getByRole("button", { name: /suggested by pantry/i }));
    expect(screen.getByText(/your pantry shelf is empty/i)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Show all recipes" }));
    expect(screen.getByRole("button", { name: /all recipes/i, pressed: true })).toBeVisible();
    expect(screen.getByLabelText("Matching recipes")).toBeVisible();
  });

  it("prints on the pantry chip the number of recipes its view lists", () => {
    window.localStorage.setItem(PANTRY_KEY, JSON.stringify(["egg"]));
    render(<RecipeFinderClient />);

    const chip = screen.getByRole("button", { name: /suggested by pantry/i });
    fireEvent.click(chip);
    const listed = Number(
      screen
        .getByRole("status", { name: "Recipe results" })
        .textContent!.match(/^\d+/)![0],
    );
    expect(listed).toBeGreaterThan(0);
    expect(within(screen.getByLabelText("Matching recipes")).getAllByRole("article")).toHaveLength(listed);
    expect(chip).toHaveTextContent(`(${listed})`);
  });

  it("says the cards are ranked by how much of each recipe the pantry covers", () => {
    window.localStorage.setItem(PANTRY_KEY, JSON.stringify(["egg"]));
    render(<RecipeFinderClient />);

    expect(
      screen.getByRole("status", { name: "Recipe results" }),
    ).toHaveTextContent(
      /^\d+ of \d+ recipes, ranked by how much of each recipe your pantry covers/,
    );
  });

  it("announces the pantry count when an ingredient is added or removed", () => {
    window.localStorage.setItem(PANTRY_KEY, JSON.stringify(["egg"]));
    render(<RecipeFinderClient />);
    const status = screen.getByRole("status", { name: "Recipe results" });
    expect(status).toHaveTextContent(/, 1 in your pantry$/);

    fireEvent.click(screen.getByRole("button", { name: /^\+ tomato$/i }));
    expect(status).toHaveTextContent(/, 2 in your pantry$/);

    fireEvent.click(screen.getByRole("button", { name: "Remove egg" }));
    expect(status).toHaveTextContent(/, 1 in your pantry$/);
  });

  it("leaves a half-typed ingredient unsaved on Tab and moves to the suggestions", async () => {
    const user = userEvent.setup();
    render(<RecipeFinderClient />);

    await user.type(screen.getByLabelText("Add an ingredient"), "tom");
    await user.tab();

    expect(document.activeElement?.closest(".rf-suggest-list")).not.toBeNull();
    expect(window.localStorage.getItem(PANTRY_KEY)).toBeNull();
  });

  // Each of these has to miss every card in the box, or its answer can never
  // print, so a new recipe that matches one fails here.
  it.each([
    ["cereal", /Cereal is a bowl/],
    ["  Ice  Cubes ", /Ice cubes are water, a tray/],
    ["boiled water", /Boiled water is a pot of water/],
    ["TAKEOUT", /Takeout isn't in the recipe box/],
  ])("answers a search for %s, which isn't a recipe", (query, answer) => {
    render(<RecipeFinderClient />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search recipes" }), { target: { value: query } });

    expect(screen.getByText(answer)).toBeVisible();
    expect(screen.queryByText(/Try removing the meal type/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset filters" })).toBeVisible();
  });

  it("moves focus to the recipe count when Reset filters goes with the empty state", () => {
    render(<RecipeFinderClient />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search recipes" }), { target: { value: "zzzz" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));

    const count = screen.getByRole("status", { name: "Recipe results" });
    expect(count).toHaveFocus();
    expect(count).toHaveTextContent(/^(\d+) of \1 recipes$/);
  });

  it("stops saying the pantry is saved once the browser refuses a save", () => {
    render(<RecipeFinderClient />);
    expect(screen.getByText(/your pantry is saved in this browser only/)).toBeVisible();

    const refuse = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    const regions = screen.getAllByRole("status");
    fireEvent.click(screen.getByRole("button", { name: /^\+ egg$/i }));
    fireEvent.click(screen.getAllByRole("button", { name: /^Save recipe: / })[0]!);
    refuse.mockRestore();

    expect(screen.getByRole("button", { name: "Remove egg" })).toBeVisible();
    expect(screen.queryByText(/your pantry is saved/)).not.toBeInTheDocument();
    // Each region was in the page before its words were, so the warnings are read out.
    for (const words of [/^Browser storage is unavailable\. Changes/, /^Browser storage is unavailable\. Your saved recipes/]) {
      expect(regions).toContain(screen.getByText(words).closest("[role=status]"));
    }
  });

  it("keeps the ordinary empty state for a search that just misses", () => {
    render(<RecipeFinderClient />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search recipes" }), { target: { value: "zzzz" } });

    expect(screen.getByText("No recipes match these filters.")).toBeVisible();
    expect(screen.getByText(/Try removing the meal type/)).toBeVisible();
  });

  it("moves focus to the plan form, already on the recipe, when a card is planned", () => {
    Element.prototype.scrollIntoView = jest.fn();
    render(<RecipeFinderClient />);
    const card = screen.getAllByRole("button", { name: /^Plan meal: / })[2]!;
    const title = card.getAttribute("aria-label")!.replace("Plan meal: ", "");

    fireEvent.click(card);
    const select = screen.getByRole("combobox", { name: "Recipe to plan" });
    expect(select).toHaveFocus();
    expect(select).toHaveDisplayValue(title);
  });

  it("names the card buttons by the words they show", async () => {
    const user = userEvent.setup();
    render(<RecipeFinderClient />);
    const save = screen.getAllByRole("button", { name: /^Save recipe: / })[0]!;
    expect(save).toHaveTextContent("Save recipe");
    await user.click(save);
    const saved = screen.getAllByRole("button", { name: /^Saved: / })[0]!;
    expect(saved).toHaveTextContent("Saved");
    expect(saved).toHaveAttribute("aria-pressed", "true");
  });
});
