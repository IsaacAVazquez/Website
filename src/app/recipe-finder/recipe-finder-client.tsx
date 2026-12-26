"use client";

import {
  type FormEvent,
  type KeyboardEvent,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { ChefHat, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { RECIPES } from "@/data/recipesSnapshot";
import { useIsClient } from "@/hooks/useIsClient";
import { isSecondPress } from "@/lib/doublePress";
import {
  formatTotalTime,
  getIngredientCatalog,
  searchRecipes,
  type DietTag,
  type Recipe,
  type RecipeCategory,
  type RecipeMatch,
} from "@/lib/recipes";
import { indexCardLines } from "./indexCard";
import "./recipe-finder.css";
import { useBrowserRecord } from "@/hooks/useBrowserRecord";
import { parseRecipePlan, RECIPE_PLAN_KEY } from "@/lib/recipePlan";
import { RecipeMealPlan } from "./RecipeMealPlan";
import { StorageNotice } from "@/components/StorageNotice";
import { ConfirmRemove, focusNeighbour } from "@/components/ui/ConfirmRemove";

const PANTRY_STORAGE_KEY = "recipe-finder:pantry:v1";

type ViewId = "all" | "quick" | "vegetarian" | "pantry";

const VIEW_LABELS: Record<ViewId, string> = {
  all: "All recipes",
  quick: "Quick wins",
  vegetarian: "Vegetarian",
  pantry: "Suggested by pantry",
};

const CATEGORY_OPTIONS: { value: RecipeCategory | "all"; label: string }[] = [
  { value: "all", label: "Any time" },
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "side", label: "Sides" },
  { value: "snack", label: "Snacks" },
  { value: "dessert", label: "Desserts" },
  { value: "drink", label: "Drinks" },
];

const CATEGORY_LABELS: Record<RecipeCategory, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  dessert: "Dessert",
  snack: "Snack",
  side: "Side",
  drink: "Drink",
};

const DIET_OPTIONS: { value: DietTag | "all"; label: string }[] = [
  { value: "all", label: "Any diet" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "gluten-free", label: "Gluten-free" },
  { value: "dairy-free", label: "Dairy-free" },
  { value: "high-protein", label: "High-protein" },
  { value: "low-carb", label: "Low-carb" },
];

const QUICK_PICKS = [
  "egg",
  "chicken breast",
  "rice",
  "pasta",
  "tomato",
  "onion",
  "garlic",
  "potato",
  "bread",
  "cheese",
  "spinach",
  "lemon",
];

/** Caps on what a saved pantry can hold, so a damaged store never prints a novel as one tag. */
const MAX_PANTRY_ITEMS = 200;
const MAX_PANTRY_ITEM_LENGTH = 60;

/** Trimmed, lowercased, capped, deduplicated, blanks dropped: the one shape a pantry item takes, typed or restored. */
function cleanPantryItems(values: unknown[]): string[] {
  const items = values
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim().toLowerCase().slice(0, MAX_PANTRY_ITEM_LENGTH))
    .filter(Boolean);
  return Array.from(new Set(items)).slice(0, MAX_PANTRY_ITEMS);
}

/** The saved pantry, or an empty one when the store holds anything but a JSON list. */
function parsePantry(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? cleanPantryItems(parsed) : [];
  } catch {
    return [];
  }
}

function totalMinutes(recipe: Recipe): number {
  return recipe.prepMinutes + recipe.cookMinutes;
}

export function RecipeFinderClient() {
  // The pantry is read from the shared store, which also carries another
  // tab's edits in, and the server render sees an empty shelf. Each edit
  // builds on the latest save.
  const {
    value: pantry,
    update: updatePantry,
    status: pantryStatus,
  } = useBrowserRecord(PANTRY_STORAGE_KEY, parsePantry);
  const hydrated = useIsClient();
  const [pantryDraft, setPantryDraft] = useState("");
  // The latest last, so a slip or the second half of a double click can be taken back one at a time.
  const [removed, setRemoved] = useState<string[]>([]);
  const undoable = removed.filter((item) => !pantry.includes(item));
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<RecipeCategory | "all">("all");
  const [view, setView] = useState<ViewId>("all");
  const [diet, setDiet] = useState<DietTag | "all">("all");
  const [openRecipeId, setOpenRecipeId] = useState<string | null>(null);
  const pantryInputRef = useRef<HTMLInputElement>(null);
  const countRef = useRef<HTMLParagraphElement>(null);

  const ingredientCatalog = useMemo(() => getIngredientCatalog(RECIPES), []);

  const suggestions = useMemo(() => {
    const draft = pantryDraft.trim().toLowerCase();
    if (!draft) return [];
    return ingredientCatalog
      .filter((item) => item.includes(draft) && !pantry.includes(item))
      .slice(0, 6);
  }, [pantryDraft, ingredientCatalog, pantry]);

  // The pantry view's count describes the whole corpus, independent of
  // whatever meal, diet, or search filter is active.
  const overallMatches = useMemo(() => searchRecipes(RECIPES, pantry, {}), [pantry]);
  const hasPantry = pantry.some((item) => item.trim().length > 0);
  const pantrySuggested = useMemo(
    () => overallMatches.filter((match) => match.matched.length > 0).length,
    [overallMatches],
  );

  const baseMatches = useMemo<RecipeMatch[]>(() => {
    // The "Vegetarian" view forces the diet filter to vegetarian even if the
    // diet select is "all". Otherwise the diet select wins.
    const effectiveDiet: DietTag | "all" = view === "vegetarian" ? "vegetarian" : diet;
    return searchRecipes(RECIPES, pantry, { query, category, diet: effectiveDiet });
  }, [pantry, query, category, diet, view]);

  const visibleMatches = useMemo<RecipeMatch[]>(() => {
    if (view === "quick") {
      return baseMatches.filter((match) => totalMinutes(match.recipe) <= 15);
    }
    if (view === "pantry") {
      return baseMatches.filter((match) => match.matched.length > 0);
    }
    return baseMatches;
  }, [baseMatches, view]);

  const {
    value: plan,
    update: updatePlan,
    status: planStatus,
  } = useBrowserRecord(RECIPE_PLAN_KEY, parseRecipePlan);
  const [savedOnly, setSavedOnly] = useState(false);
  const [plannedRecipeId, setPlannedRecipeId] = useState(RECIPES[0].id);
  function toggleSaved(id: string) {
    updatePlan((latest) => ({
      ...latest,
      favorites: latest.favorites.includes(id)
        ? latest.favorites.filter((entry) => entry !== id)
        : [...latest.favorites, id],
    }));
  }
  const displayedMatches = savedOnly
    ? visibleMatches.filter((match) => plan.favorites.includes(match.recipe.id))
    : visibleMatches;
  const totalRecipes = RECIPES.length;

  function addIngredient(rawValue: string) {
    const values = cleanPantryItems(rawValue.split(","));
    if (values.length === 0) return;
    updatePantry((latest) => cleanPantryItems([...latest, ...values]));
    setPantryDraft("");
    pantryInputRef.current?.focus();
  }

  function removeIngredient(value: string) {
    updatePantry((latest) => latest.filter((item) => item !== value));
    setRemoved([...undoable, value]);
    pantryInputRef.current?.focus();
  }

  function undoRemove() {
    updatePantry((latest) => cleanPantryItems([...latest, ...undoable.slice(-1)]));
    // Undo goes with the last removed item.
    if (undoable.length === 1) pantryInputRef.current?.focus();
  }

  function clearPantry() {
    updatePantry(() => []);
    setRemoved([]);
    pantryInputRef.current?.focus();
  }

  function handlePantrySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    addIngredient(pantryDraft);
  }

  function handlePantryKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // A comma commits like Enter. Tab is left to move on, so it can reach the suggestions under the field.
    if (event.key === ",") {
      const value = pantryDraft.trim();
      if (value) {
        event.preventDefault();
        addIngredient(value);
      }
    }
  }

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setDiet("all");
    setView("all");
  }

  function selectView(next: ViewId) {
    setView(next);
    // Reset an incompatible meal filter so the nav choice feels authoritative.
    if (next === "quick" || next === "vegetarian" || next === "pantry") {
      setCategory("all");
    }
  }

  return (
    <div className="rf-root">
      <div className="c97-shell c97-frame rf-page">
        <header className="rf-head">
          <h1>Recipe Finder</h1>
          <p className="rf-lede">
            Add the ingredients you have on hand and the recipes reorder by how much of each one you already have, so
            the ones you can cook tonight come first. Staples like salt, pepper, cooking oil, and water count as already
            in every kitchen, so those tick on their own.
          </p>
        </header>

        <div className="rf-book">
          <section className="rf-shelf" aria-labelledby="rf-shelf-title">
            <h2 id="rf-shelf-title">Pantry</h2>
            <PantryShelf
              pantry={pantry}
              hydrated={hydrated}
              pantryDraft={pantryDraft}
              suggestions={suggestions}
              onDraftChange={setPantryDraft}
              onAdd={addIngredient}
              onRemove={removeIngredient}
              lastRemoved={undoable.at(-1)}
              onUndo={undoRemove}
              onClear={clearPantry}
              onSubmit={handlePantrySubmit}
              onKeyDown={handlePantryKeyDown}
              inputRef={pantryInputRef}
            />
            <p className="rf-note">
              I added every recipe here by hand, which keeps the ingredient names consistent enough for the matcher to
              work{pantryStatus === "memory-only" ? "." : ", and your pantry is saved in this browser only."}
            </p>
            <StorageNotice status={pantryStatus} className="rf-note" />
          </section>

          <section className="rf-results" aria-labelledby="rf-results-title">
            <div className="rf-results-head">
              <h2 id="rf-results-title">Find something to cook</h2>
              <label className="rf-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search recipes"
                  placeholder="Search by name or ingredient…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
            </div>

            <div className="rf-toolbar">
              <div className="rf-chips" role="group" aria-label="Recipe views">
                {(Object.keys(VIEW_LABELS) as ViewId[]).map((id) => {
                  const isActive = view === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectView(id)}
                      aria-pressed={isActive}
                      className="rf-chip"
                    >
                      {id === "quick" && <Sparkles size={14} aria-hidden="true" />}
                      {id === "vegetarian" && <ChefHat size={14} aria-hidden="true" />}
                      {id === "pantry" && <Plus size={14} aria-hidden="true" />}
                      <span>{VIEW_LABELS[id]}</span>
                      {id === "pantry" && hasPantry ? <span>({pantrySuggested})</span> : null}
                    </button>
                  );
                })}
              </div>

              <div className="rf-chips" role="group" aria-label="Meal time">
                {CATEGORY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={category === option.value}
                    onClick={() => setCategory(option.value)}
                    className="rf-chip"
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="rf-diet">
                <label htmlFor="recipe-diet-select" className="c97-kicker">
                  Diet
                </label>
                <select
                  id="recipe-diet-select"
                  aria-label="Filter by diet"
                  value={diet}
                  onChange={(event) => setDiet(event.target.value as DietTag | "all")}
                  disabled={view === "vegetarian"}
                  className="rf-field rf-select"
                >
                  {DIET_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {view === "vegetarian" ? (
                  <p className="rf-note">Vegetarian view is active. Switch to All recipes to use other diets.</p>
                ) : null}
              </div>
            </div>

            <p
              ref={countRef}
              tabIndex={-1}
              className="rf-count"
              role="status"
              aria-label="Recipe results"
              aria-live="polite"
            >
              {displayedMatches.length} of {totalRecipes} recipes
              {hasPantry ? (
                <>
                  , ranked by how much of each recipe your pantry covers
                  {/* An add or a remove can leave the line above as it was, so this gives the live region a change to announce. */}
                  <span className="sr-only">, {pantry.length} in your pantry</span>
                </>
              ) : null}
            </p>

            <label className="rf-saved-filter">
              <input
                type="checkbox"
                checked={savedOnly}
                onChange={(event) => setSavedOnly(event.target.checked)}
              />{" "}
              Saved recipes only ({plan.favorites.length})
            </label>
            <StorageNotice status={planStatus} className="">
              Browser storage is unavailable. Your saved recipes and meals only last in this tab.
            </StorageNotice>
            <ResultsGrid
              query={query}
              favorites={plan.favorites}
              onSave={(id, card) => {
                // Under the saved filter, unsaving a recipe takes its card and the pressed button away.
                if (savedOnly) focusNeighbour(card, countRef.current);
                toggleSaved(id);
              }}
              onPlan={(id) => {
                // Rendered first, so the select already names this recipe when focus reaches it.
                flushSync(() => setPlannedRecipeId(id));
                const planSection = document.getElementById("meal-plan");
                planSection?.scrollIntoView({ behavior: "instant" });
                planSection?.querySelector("select")?.focus();
              }}
              matches={displayedMatches}
              pantry={pantry}
              pantryIsEmpty={hydrated && !hasPantry && view === "pantry"}
              onReset={() => {
                // The button goes with the empty state, so the new count above the cards takes its focus.
                flushSync(() => {
                  resetFilters();
                  setSavedOnly(false);
                });
                countRef.current?.focus();
              }}
              openRecipeId={openRecipeId}
              onToggleRecipe={(id) =>
                setOpenRecipeId((current) => (current === id ? null : id))
              }
            />
          </section>
        </div>
        <RecipeMealPlan
          plan={plan}
          update={updatePlan}
          pantry={pantry}
          selectedId={plannedRecipeId}
          onSelect={setPlannedRecipeId}
        />
      </div>
    </div>
  );
}

interface PantryShelfProps {
  inputRef: RefObject<HTMLInputElement | null>;
  pantry: string[];
  hydrated: boolean;
  pantryDraft: string;
  suggestions: string[];
  onDraftChange: (value: string) => void;
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
  lastRemoved: string | undefined;
  onUndo: () => void;
  onClear: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

function PantryShelf({
  inputRef,
  pantry,
  hydrated,
  pantryDraft,
  suggestions,
  onDraftChange,
  onAdd,
  onRemove,
  lastRemoved,
  onUndo,
  onClear,
  onSubmit,
  onKeyDown,
}: PantryShelfProps) {
  return (
    <div className="rf-shelf-body">
      <form onSubmit={onSubmit} className="rf-pantry-form">
        <label htmlFor="pantry-input" className="sr-only">
          Add an ingredient
        </label>
        <div className="rf-suggest">
          <input
            ref={inputRef}
            id="pantry-input"
            type="text"
            value={pantryDraft}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="e.g. chicken, lemon"
            autoComplete="off"
            className="rf-field"
          />
          {suggestions.length > 0 ? (
            <ul className="rf-suggest-list">
              {suggestions.map((suggestion) => (
                <li key={suggestion}>
                  <button type="button" onClick={() => onAdd(suggestion)}>
                    <Plus size={14} aria-hidden="true" />
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={!pantryDraft.trim()}
          aria-label="Add ingredient"
          className="rf-quickadd"
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </form>

      {!hydrated ? (
        // Neither "empty" nor a returning visitor's saved pantry is known
        // yet, so show a neutral placeholder instead of flashing the empty
        // prompt in ahead of the real list.
        <span className="c97-skeleton rf-skeleton" />
      ) : pantry.length === 0 ? (
        <p className="rf-note">Add what&rsquo;s in your kitchen, or tap a quick add below.</p>
      ) : (
        <>
          <ul className="rf-tags" aria-label="Pantry ingredients">
            {pantry.map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onRemove(item)}
                  aria-label={`Remove ${item}`}
                  className="rf-tag"
                >
                  <span>{item}</span>
                  <X size={12} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <ConfirmRemove
            // Clear asks about the list it was pressed on, so changing the pantry drops the question.
            key={pantry.join("|")}
            name="the pantry"
            label="Clear"
            icon={
              <>
                <Trash2 size={14} aria-hidden="true" />
                Clear
              </>
            }
            keepLabel="Keep them"
            className="rf-quickadd rf-clear"
            onConfirm={onClear}
          />
        </>
      )}

      <div role="status" className="c97-status rf-undo">
        {lastRemoved ? (
          <>
            Removed {lastRemoved}.
            <button type="button" onClick={onUndo} aria-label={`Undo removing ${lastRemoved}`} className="rf-quickadd">
              Undo
            </button>
          </>
        ) : null}
      </div>

      <div className="rf-quickadds" aria-label="Quick adds" role="group">
        {QUICK_PICKS.filter((pick) => !pantry.includes(pick)).map((pick) => (
          <button
            key={pick}
            type="button"
            // The Undo line and the picks before this one go away with a press, so it can slide
            // under the second half of a double click.
            onClick={(event) => {
              if (!isSecondPress(event)) onAdd(pick);
            }}
            className="rf-quickadd"
          >
            + {pick}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Searches for things that aren't recipes. Each one misses every card in the
 * box, so the empty state answers it. Listed in docs/EASTER_EGGS.md.
 */
const NOT_A_RECIPE = new Map([
  ["cereal", "Cereal is a bowl, the cereal, and then the milk. I didn't write a card for it."],
  ["ice cubes", "Ice cubes are water, a tray, and about four hours in the freezer. I didn't write a card for those."],
  ["boiled water", "Boiled water is a pot of water on high heat until it bubbles. I didn't write a card for it."],
  ["takeout", "Takeout isn't in the recipe box. It wins on prep time, and I can't argue with that."],
]);

interface ResultsGridProps {
  /** The search as typed, for the searches that aren't recipes. */
  query: string;
  favorites: string[];
  onSave: (id: string, card: Element | null) => void;
  onPlan: (id: string) => void;
  matches: RecipeMatch[];
  pantry: string[];
  /** The pantry view with nothing on the shelf, which needs a different prompt than a filter miss. */
  pantryIsEmpty: boolean;
  onReset: () => void;
  openRecipeId: string | null;
  onToggleRecipe: (id: string) => void;
}

function ResultsGrid({
  query,
  favorites,
  onSave,
  onPlan,
  matches,
  pantry,
  pantryIsEmpty,
  onReset,
  openRecipeId,
  onToggleRecipe,
}: ResultsGridProps) {
  if (matches.length === 0) {
    const notARecipe = NOT_A_RECIPE.get(query.trim().toLowerCase().replace(/\s+/g, " "));
    return (
      <div className="rf-empty">
        {pantryIsEmpty ? (
          <>
            <p>Your pantry shelf is empty, so there is nothing to suggest yet.</p>
            <p className="rf-note">
              Add a few ingredients to the pantry and the recipes that use them show up here.
            </p>
          </>
        ) : (
          <>
            <p>{notARecipe ?? "No recipes match these filters."}</p>
            {notARecipe ? null : (
              <p className="rf-note">
                Try removing the meal type or adding more pantry items.
              </p>
            )}
          </>
        )}
        <button type="button" onClick={onReset} className="c97-btn-ghost">
          {pantryIsEmpty ? "Show all recipes" : "Reset filters"}
        </button>
      </div>
    );
  }

  return (
    <ul className="rf-grid" aria-label="Matching recipes">
      {matches.map((match) => (
        <li key={match.recipe.id}>
          <RecipeIndexCard
            recipe={match.recipe}
            pantry={pantry}
            isOpen={openRecipeId === match.recipe.id}
            actions={
              <div className="rf-card-actions">
                <button
                  type="button"
                  className="rf-plan-button"
                  aria-pressed={favorites.includes(match.recipe.id)}
                  aria-label={`${favorites.includes(match.recipe.id) ? "Saved" : "Save recipe"}: ${match.recipe.title}`}
                  onClick={(event) => {
                    // Under the saved filter the next card can land under a second press.
                    if (!isSecondPress(event)) onSave(match.recipe.id, event.currentTarget.closest("li"));
                  }}
                >
                  {favorites.includes(match.recipe.id) ? "Saved" : "Save recipe"}
                </button>
                <button
                  type="button"
                  className="rf-plan-button"
                  onClick={() => onPlan(match.recipe.id)}
                  aria-label={`Plan meal: ${match.recipe.title}`}
                >
                  Plan meal
                </button>
              </div>
            }
            onToggleSteps={() => onToggleRecipe(match.recipe.id)}
          />
        </li>
      ))}
    </ul>
  );
}

interface RecipeIndexCardProps {
  recipe: Recipe;
  pantry: string[];
  isOpen: boolean;
  onToggleSteps: () => void;
  actions: ReactNode;
}

/**
 * The signature: a ruled index card. In the list it prints only the name, the
 * time, and how many ingredients are still missing, so 26 recipes scan as a
 * short list. Selecting one opens its ingredient list, which ticks off what
 * the pantry already covers, and its steps on the same card.
 */
function RecipeIndexCard({
  recipe,
  pantry,
  isOpen,
  onToggleSteps,
  actions,
}: RecipeIndexCardProps) {
  const card = useMemo(() => indexCardLines(recipe, pantry), [recipe, pantry]);
  const detailId = `recipe-detail-${recipe.id}`;

  return (
    <article className="rf-card">
      <header className="rf-card-head">
        <div>
          <h3 className="rf-card-title">{recipe.title}</h3>
          <p className="rf-card-meta">
            {recipe.cuisine} · {CATEGORY_LABELS[recipe.category]}
          </p>
        </div>
        <div className="rf-card-corner">
          <span>
            <strong>{formatTotalTime(recipe)}</strong>
          </span>
          <span>Serves {recipe.servings}</span>
        </div>
      </header>

      <p className="rf-card-need" data-complete={card.counts.need === 0 || undefined}>
        {card.counts.need === 0
          ? "You have every ingredient"
          : `Missing ${card.counts.need} of ${card.lines.length} ingredients`}
      </p>

      <button
        type="button"
        className="rf-card-toggle"
        onClick={onToggleSteps}
        aria-expanded={isOpen}
        aria-controls={detailId}
      >
        {isOpen ? "Hide ingredients and steps" : "Ingredients and steps"}
      </button>

      {isOpen ? (
        <div id={detailId} className="rf-card-detail">
          <ul className="rf-ingredients" aria-label={`Ingredients for ${recipe.title}`}>
            {card.lines.map((line, index) => (
              <li key={`${recipe.id}-${index}`} className="rf-line" data-have={line.have}>
                <span className="rf-tick" aria-hidden="true">
                  <svg viewBox="0 0 14 14">
                    <rect x="1" y="1" width="12" height="12" className="rf-tick-box" />
                    {line.have ? (
                      <path d="M3 7.5L6 10.5L11 4" className="rf-tick-check" />
                    ) : null}
                  </svg>
                </span>
                <span>
                  <span className="sr-only">{line.have ? "In your pantry: " : "Still need: "}</span>
                  {line.name}
                  {line.staple ? <span className="rf-staple">staple</span> : null}
                </span>
              </li>
            ))}
          </ul>

          <div className="rf-card-steps">
            <ol>
              {recipe.instructions.map((step, index) => (
                <li key={index}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            {recipe.tags.length > 0 ? (
              <div className="rf-card-tags">
                {recipe.tags.map((tag) => (
                  <span key={tag} className="rf-card-tag">
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {actions}
    </article>
  );
}
