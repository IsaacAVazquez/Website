import { fireEvent, render, screen } from "@testing-library/react";
import type { FrontierModel } from "@/types/frontierModels";
import { frontierModelsSnapshot } from "@/data/frontierModelsSnapshot";
import { FrontierModelsClient } from "../frontier-models-client";
import { DEFAULT_FRONTIER_MODELS_STATE } from "../frontier-models-state";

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

jest.mock("../components/FrontierModelsTable", () => ({
  FrontierModelsTable: ({
    models,
    selectedModelId,
    onSelectModel,
  }: {
    models: FrontierModel[];
    selectedModelId: string | null;
    onSelectModel: (id: string | null) => void;
  }) => (
    <div data-testid="frontier-table">
      {models.map((model) => (
        <button
          key={model.id}
          type="button"
          aria-controls={selectedModelId === model.id ? `frontier-row-detail-${model.id}` : undefined}
          onClick={() => onSelectModel(model.id)}
        >
          {model.name}
        </button>
      ))}
    </div>
  ),
}));

jest.mock("../components/FrontierCostContextChart", () => ({
  FrontierCostContextChart: ({
    models,
    onSelectModel,
  }: {
    models: FrontierModel[];
    onSelectModel: (id: string | null) => void;
  }) => (
    <div data-testid="frontier-chart">
      {models.map((model) => (
        <button key={model.id} type="button" onClick={() => onSelectModel(model.id)}>
          Chart {model.name}
        </button>
      ))}
    </div>
  ),
}));

describe("FrontierModelsClient", () => {
  beforeEach(() => {
    currentSearchParams = new URLSearchParams();
    mockPush.mockReset();
    mockReplace.mockReset();
  });

  it("renders the model tracker with its chart and table and navigates filter changes", () => {
    render(
      <FrontierModelsClient
        initialState={DEFAULT_FRONTIER_MODELS_STATE}
        snapshot={frontierModelsSnapshot}
      />
    );

    expect(
      screen.getByRole("heading", { level: 1, name: /frontier model tracker/i })
    ).toBeVisible();
    expect(screen.getByTestId("frontier-chart")).toBeVisible();
    expect(screen.getByTestId("frontier-table")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /OpenAI/ }));
    expect(mockPush).toHaveBeenLastCalledWith("/frontier-models?provider=openai", {
      scroll: false,
    });
  });

  it("shows every provider on Back to the bare URL while the server's state still names the provider left", () => {
    // Back keeps the props of the last server render, here the Anthropic filter.
    render(
      <FrontierModelsClient
        initialState={{ ...DEFAULT_FRONTIER_MODELS_STATE, provider: "anthropic" }}
        snapshot={frontierModelsSnapshot}
      />
    );

    expect(screen.getByRole("button", { name: "All providers" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Anthropic/ })).toHaveAttribute("aria-pressed", "false");
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("keeps modality and price tier one action away until one of them is set", () => {
    const { unmount } = render(
      <FrontierModelsClient
        initialState={DEFAULT_FRONTIER_MODELS_STATE}
        snapshot={frontierModelsSnapshot}
      />
    );

    // The provider filter stays out in the open.
    expect(screen.getByRole("group", { name: "Provider" }).closest("details")).toBeNull();
    const extra = screen.getByRole("group", { name: "Modality", hidden: true }).closest("details");
    expect(extra).not.toBeNull();
    expect(extra).not.toHaveAttribute("open");
    expect(extra).toContainElement(screen.getByRole("group", { name: "Price tier", hidden: true }));
    unmount();

    currentSearchParams = new URLSearchParams("tier=budget");
    render(
      <FrontierModelsClient
        initialState={DEFAULT_FRONTIER_MODELS_STATE}
        snapshot={frontierModelsSnapshot}
      />
    );
    expect(screen.getByRole("group", { name: "Price tier" }).closest("details")).toHaveAttribute("open");
  });

  it("will not close the extra filters while one of them is set", () => {
    currentSearchParams = new URLSearchParams("tier=budget");
    render(
      <FrontierModelsClient
        initialState={DEFAULT_FRONTIER_MODELS_STATE}
        snapshot={frontierModelsSnapshot}
      />
    );

    // jsdom does not toggle a details on click, so the cancelled click is the
    // evidence: fireEvent returns false when the handler prevented the default.
    const details = screen.getByRole("group", { name: "Price tier" }).closest("details") as HTMLElement;
    expect(fireEvent.click(details.querySelector("summary") as HTMLElement)).toBe(false);
    expect(details).toHaveAttribute("open");
    // The summary says why, so it does not read as a control that does nothing.
    expect(details.querySelector("summary")).toHaveAttribute("aria-disabled", "true");
    expect(details.querySelector("summary")).toHaveTextContent("Open while a filter is set");
  });

  it("lets the extra filters open and close while neither is set", () => {
    render(
      <FrontierModelsClient
        initialState={DEFAULT_FRONTIER_MODELS_STATE}
        snapshot={frontierModelsSnapshot}
      />
    );

    const details = screen
      .getByRole("group", { name: "Price tier", hidden: true })
      .closest("details") as HTMLElement;
    expect(fireEvent.click(details.querySelector("summary") as HTMLElement)).toBe(true);
  });

  it("links the hero to the spec sheet", () => {
    render(
      <FrontierModelsClient
        initialState={DEFAULT_FRONTIER_MODELS_STATE}
        snapshot={frontierModelsSnapshot}
      />
    );

    const link = screen.getByRole("link", { name: "Jump to the spec sheet" });
    const target = document.getElementById((link.getAttribute("href") as string).slice(1));
    expect(target).toContainElement(screen.getByTestId("frontier-table"));
  });

  it("states how many models the fact check changed, matched, and could not find", () => {
    render(
      <FrontierModelsClient
        initialState={DEFAULT_FRONTIER_MODELS_STATE}
        snapshot={{
          ...frontierModelsSnapshot,
          liveFacts: {
            checkedAt: "2026-09-27T07:30:00.000Z",
            sources: ["models.dev", "openrouter"],
            updated: 6,
            confirmed: 1,
            curatedOnly: 2,
          },
        }}
      />
    );

    expect(screen.getByText(/facts auto-checked September 27, 2026/)).toHaveTextContent(
      "facts auto-checked September 27, 2026 against models.dev + openrouter · 6 changed by the check, 1 matched, 2 not found in either catalog"
    );
  });

  it("selects a model through the rendered table", () => {
    render(
      <FrontierModelsClient
        initialState={DEFAULT_FRONTIER_MODELS_STATE}
        snapshot={frontierModelsSnapshot}
      />
    );

    // Read from the snapshot, so refreshing the curated list cannot break this.
    const [model] = frontierModelsSnapshot.models;
    fireEvent.click(screen.getByRole("button", { name: model.name }));

    expect(mockPush).toHaveBeenLastCalledWith(
      `/frontier-models?model=${model.id}`,
      { scroll: false }
    );
  });

  it("brings the row a chart dot opens into view and onto focus", () => {
    const [model, other] = frontierModelsSnapshot.models;
    const client = () => <FrontierModelsClient initialState={DEFAULT_FRONTIER_MODELS_STATE} snapshot={frontierModelsSnapshot} />;
    const { rerender } = render(client());
    const row = screen.getByRole("button", { name: model.name });
    jest.spyOn(row, "getBoundingClientRect").mockReturnValue({ top: 2400 } as DOMRect);
    const scrollIntoView = jest.fn();
    row.scrollIntoView = scrollIntoView;

    fireEvent.click(screen.getByRole("button", { name: `Chart ${model.name}` }));
    expect(mockPush).toHaveBeenLastCalledWith(`/frontier-models?model=${model.id}`, { scroll: false });
    currentSearchParams = new URLSearchParams(`model=${model.id}`);
    rerender(client());

    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(row).toHaveFocus();

    // A pick from the table itself leaves focus and scroll alone.
    fireEvent.click(screen.getByRole("button", { name: other.name }));
    currentSearchParams = new URLSearchParams(`model=${other.id}`);
    rerender(client());
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: other.name })).not.toHaveFocus();
  });
});
