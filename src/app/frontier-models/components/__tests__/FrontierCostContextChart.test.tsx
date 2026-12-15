import { act, fireEvent, render, screen } from "@testing-library/react";
import { FrontierCostContextChart } from "../FrontierCostContextChart";
import { makeModel, MODELS } from "./fixtures/models";

let observedWidth = 800;
const OriginalResizeObserver = global.ResizeObserver;

beforeAll(() => {
  global.ResizeObserver = class {
    private callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
    }
    observe() {
      this.callback(
        [{ contentRect: { width: observedWidth } } as ResizeObserverEntry],
        this as unknown as ResizeObserver
      );
    }
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterAll(() => {
  global.ResizeObserver = OriginalResizeObserver;
});

beforeEach(() => {
  observedWidth = 800;
});

function points() {
  return Array.from(document.querySelectorAll<SVGCircleElement>("circle.point"));
}

describe("FrontierCostContextChart", () => {
  it("plots each priced model as a titled, pointer-only point", () => {
    render(<FrontierCostContextChart models={MODELS} selectedModelId={null} onSelectModel={jest.fn()} />);

    const svg = document.querySelector("svg") as SVGSVGElement;
    expect(svg).toHaveAttribute("role", "img");
    expect(svg.getAttribute("aria-label")).toMatch(/for 3 frontier models/);

    expect(points()).toHaveLength(3);
    // Alpha blends (1.25 + 3 * 10) / 4 = 7.8125; Bravo has only an output price.
    const titles = points().map((point) => point.querySelector("title")?.textContent);
    expect(titles).toContain("Anthropic Alpha\nContext: 1M\nBlended price: $7.81 / 1M");
    expect(titles).toContain("OpenAI Bravo\nContext: 128K\nBlended price: $0.40 / 1M");
    // The spec sheet is the keyboard path, so no mark is a tab stop.
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(points().every((point) => !point.hasAttribute("tabindex"))).toBe(true);
    expect(svg.textContent).toContain("CONTEXT WINDOW (TOKENS, LOG)");
    expect(svg.textContent).toContain("BLENDED PRICE / 1M (USD, LOG)");
  });

  it("colours the axes and dot edges with the tokens themselves, so a theme change needs no redraw", () => {
    render(<FrontierCostContextChart models={MODELS} selectedModelId={null} onSelectModel={jest.fn()} />);

    const tickLabel = document.querySelector(".tick text") as SVGTextElement;
    expect(points()[0].style.getPropertyValue("stroke")).toBe("var(--c97-ink-2, currentColor)");
    expect(tickLabel.style.getPropertyValue("fill")).toBe("var(--c97-ink-2, currentColor)");
    const gridLine = document.querySelector(".grid-x line") as SVGLineElement;
    expect(gridLine.style.getPropertyValue("stroke")).toBe("var(--c97-rule, currentColor)");
  });

  it("lists providers in the legend and repeats the data in a screen-reader list", () => {
    render(<FrontierCostContextChart models={MODELS} selectedModelId={null} onSelectModel={jest.fn()} />);

    for (const label of ["Anthropic", "OpenAI", "Google"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    const items = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toEqual([
      "Anthropic Alpha: context 1M, blended price $7.81 per million tokens.",
      "OpenAI Bravo: context 128K, blended price $0.40 per million tokens.",
      "Google Charlie: context 2M, blended price $16.25 per million tokens.",
    ]);
  });

  it("leaves unpriced models off the plot and shows an empty state when none remain", () => {
    const unpriced = makeModel({ id: "free", name: "Free", inputPricePerMTokens: null, outputPricePerMTokens: null });
    const zero = makeModel({ id: "zero", name: "Zero", inputPricePerMTokens: 0, outputPricePerMTokens: 0 });

    const { rerender } = render(
      <FrontierCostContextChart models={[MODELS[0], unpriced]} selectedModelId={null} onSelectModel={jest.fn()} />
    );
    expect(points()).toHaveLength(1);
    expect(screen.queryByText(/Free/)).toBeNull();

    rerender(<FrontierCostContextChart models={[unpriced, zero]} selectedModelId={null} onSelectModel={jest.fn()} />);
    expect(screen.getByText("No models match the current filters.")).toBeInTheDocument();
    expect(document.querySelector("svg")).toBeNull();
  });

  it("selects a point by click and clears the selected one", () => {
    const onSelect = jest.fn();
    const { rerender } = render(
      <FrontierCostContextChart models={MODELS} selectedModelId={null} onSelectModel={onSelect} />
    );

    const point = (name: string) =>
      points().find((circle) => circle.querySelector("title")?.textContent?.includes(name)) as SVGCircleElement;
    fireEvent.click(point("Google Charlie"));
    expect(onSelect).toHaveBeenLastCalledWith("charlie");

    rerender(<FrontierCostContextChart models={MODELS} selectedModelId="charlie" onSelectModel={onSelect} />);
    expect(point("Google Charlie")).toHaveAttribute("r", "11");
    expect(point("Anthropic Alpha")).toHaveAttribute("r", "8");
    fireEvent.click(point("Google Charlie"));
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("keeps its drawing when only the select handler changes, and calls the newest one", () => {
    const { rerender } = render(
      <FrontierCostContextChart models={MODELS} selectedModelId={null} onSelectModel={jest.fn()} />
    );
    const drawn = points();

    const onSelect = jest.fn();
    rerender(<FrontierCostContextChart models={MODELS} selectedModelId={null} onSelectModel={onSelect} />);
    expect(points()).toEqual(drawn);
    expect(points()[0]).toBe(drawn[0]);

    fireEvent.click(points()[0]);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("hides every other tick label on a phone-width chart", () => {
    observedWidth = 360;
    render(<FrontierCostContextChart models={MODELS} selectedModelId={null} onSelectModel={jest.fn()} />);

    const hidden = document.querySelectorAll('.tick text[display="none"]');
    expect(hidden.length).toBeGreaterThan(0);
  });

  it("never prints the same tick label twice when one provider narrows the domain", () => {
    // One model at 1M and $3.50 gives a sub-decade domain on both axes, where
    // rounding used to print 1.1M three times and $3 at 3.2 and 3.4.
    const narrow = makeModel({ id: "narrow", name: "Narrow", contextWindow: 1_000_000, inputPricePerMTokens: 1.25, outputPricePerMTokens: 4.25 });
    render(<FrontierCostContextChart models={[narrow]} selectedModelId={null} onSelectModel={jest.fn()} />);

    const axes = Array.from(document.querySelectorAll("svg > g > g:not(.grid-x)")).filter((axis) => axis.querySelector(".tick"));
    expect(axes).toHaveLength(2);
    for (const axis of axes) {
      const labels = Array.from(axis.querySelectorAll(".tick text")).map((text) => text.textContent);
      expect(labels.length).toBeGreaterThan(1);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });

  it("draws nothing into the svg before the container has a width", () => {
    observedWidth = 0;
    render(<FrontierCostContextChart models={MODELS} selectedModelId={null} onSelectModel={jest.fn()} />);
    expect(points()).toHaveLength(0);
    // The screen-reader list still carries the data.
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("redraws at a new width when the observer reports one", () => {
    let report: ((width: number) => void) | null = null;
    const Patched = global.ResizeObserver;
    global.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        report = (width) =>
          callback([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;

    try {
      render(<FrontierCostContextChart models={MODELS} selectedModelId={null} onSelectModel={jest.fn()} />);
      expect(points()).toHaveLength(0);
      act(() => report?.(640));
      expect(document.querySelector("svg")).toHaveAttribute("width", "640");
      expect(points()).toHaveLength(3);
    } finally {
      global.ResizeObserver = Patched;
    }
  });
});
