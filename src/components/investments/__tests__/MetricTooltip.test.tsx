import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { MetricTooltip } from "@/components/investments/MetricTooltip";

describe("MetricTooltip", () => {
  it("renders an accessible tooltip on focus and closes it on blur", async () => {
    render(<MetricTooltip term="Beta (5Y)" />);

    const trigger = screen.getByRole("button", { name: "What is Beta (5Y)?" });
    fireEvent.focus(trigger);

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "5-year beta measures volatility relative to the broader market"
    );
    expect(trigger).toHaveAttribute(
      "aria-describedby",
      screen.getByRole("tooltip").getAttribute("id")
    );

    fireEvent.blur(trigger);

    await waitFor(() => {
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });
  });

  it.each([
    ["the ? mark", <MetricTooltip key="chip" term="Beta (5Y)" />],
    [
      "a label trigger",
      <MetricTooltip key="text" term="Beta (5Y)" focusable>
        Beta
      </MetricTooltip>,
    ],
  ])("closes on Escape from %s and leaves focus on the trigger", async (_kind, tooltip) => {
    const onKeyDown = jest.fn();
    render(<div onKeyDown={onKeyDown}>{tooltip}</div>);

    const trigger = screen.getByRole("button", { name: "What is Beta (5Y)?" });
    act(() => trigger.focus());
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();
    expect(trigger).not.toHaveAttribute("aria-describedby");
    // The Escape that closed the bubble stops there, so a dialog around the trigger stays open.
    expect(onKeyDown).not.toHaveBeenCalled();

    // With nothing left to close, the next Escape goes on to whatever holds the trigger.
    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(onKeyDown).toHaveBeenCalledTimes(1);

    // Enter on the trigger brings the bubble back without leaving it.
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it("does not bubble clicks into a surrounding interactive row", () => {
    const onRowClick = jest.fn();

    render(
      <div onClick={onRowClick}>
        <MetricTooltip term="Market Cap" />
      </div>
    );

    fireEvent.click(screen.getByRole("button", { name: "What is Market Cap?" }));

    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("finds the definition for a sentence-case label", async () => {
    render(<MetricTooltip term="Gross margin" />);

    fireEvent.focus(screen.getByRole("button", { name: "What is Gross margin?" }));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Revenue minus cost of goods sold"
    );
  });

  it("renders nothing when a definition is unavailable", () => {
    const { container } = render(<MetricTooltip term="Unknown metric" />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("MetricTooltip bubble", () => {
  it("stays open while the pointer rests on it, and closes when the pointer leaves it", async () => {
    render(<MetricTooltip term="Market Cap" />);
    const trigger = screen.getByRole("button", { name: "What is Market Cap?" });
    fireEvent.mouseEnter(trigger);
    const bubble = await screen.findByRole("tooltip");
    await waitFor(() => expect(bubble).toHaveStyle({ opacity: "1" }));

    // The pointer goes straight from one to the other.
    fireEvent.mouseLeave(trigger, { relatedTarget: bubble });
    expect(screen.getByRole("tooltip")).toBe(bubble);
    expect(bubble).toHaveStyle({ opacity: "1" });

    fireEvent.mouseLeave(bubble);
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("waits for a pointer that crosses the page on its way to the bubble, and not for one on another term", () => {
    jest.useFakeTimers();
    render(
      <>
        <MetricTooltip term="Market Cap" />
        <MetricTooltip term="Beta (5Y)" />
      </>
    );
    const cap = screen.getByRole("button", { name: "What is Market Cap?" });
    fireEvent.mouseEnter(cap);
    const bubble = screen.getByRole("tooltip");
    fireEvent.mouseLeave(cap);
    act(() => jest.advanceTimersByTime(100));
    fireEvent.mouseEnter(bubble);
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByRole("tooltip")).toBe(bubble);

    fireEvent.mouseLeave(bubble);
    fireEvent.mouseEnter(screen.getByRole("button", { name: "What is Beta (5Y)?" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent(/^5-year beta/);
    jest.useRealTimers();
  });

  it("keeps a press on the bubble from moving focus or reaching the row around the trigger", async () => {
    const onRowClick = jest.fn();
    render(
      <div onClick={onRowClick}>
        <MetricTooltip term="Market Cap" />
      </div>
    );
    fireEvent.mouseEnter(screen.getByRole("button", { name: "What is Market Cap?" }));
    const bubble = await screen.findByRole("tooltip");

    // fireEvent returns false when the default action, which moves focus, was prevented.
    expect(fireEvent.mouseDown(bubble)).toBe(false);
    fireEvent.click(bubble);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("closes a hovered bubble on Escape wherever focus is, before a dialog behind it hears the key", async () => {
    // A modal listens on the window, the way useModal does.
    const onEscape = jest.fn();
    window.addEventListener("keydown", onEscape);
    try {
      render(<MetricTooltip term="Market Cap" />);
      fireEvent.mouseEnter(screen.getByRole("button", { name: "What is Market Cap?" }));
      expect(await screen.findByRole("tooltip")).toBeInTheDocument();
      expect(document.body).toHaveFocus();

      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
      expect(onEscape).not.toHaveBeenCalled();

      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(onEscape).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("keydown", onEscape);
    }
  });

  it("stays closed when Escape takes it out from under a resting pointer", async () => {
    render(<MetricTooltip term="Market Cap" />);
    const trigger = screen.getByRole("button", { name: "What is Market Cap?" });
    fireEvent.mouseEnter(trigger);
    const bubble = await screen.findByRole("tooltip");
    // jsdom has no pointer, so the bubble is told it is under one.
    jest.spyOn(bubble, "matches").mockImplementation((selector) => selector === ":hover");
    fireEvent.keyDown(document.body, { key: "Escape" });

    // The browser reports the pointer entering what the bubble covered.
    fireEvent.mouseEnter(trigger);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    fireEvent.mouseLeave(trigger);
    fireEvent.mouseMove(document.body);
    fireEvent.mouseEnter(trigger);
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();
  });
});

describe("MetricTooltip placement", () => {
  beforeEach(() => {
    jest.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(208);
    jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(100);
    jest.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1024);
  });
  afterEach(() => jest.restoreAllMocks());

  // The pointer can rest on the bubble, so a term under it could not be reached.
  const box = (left: number, top: number) =>
    ({ left, right: left + 80, width: 80, top, bottom: top + 14, height: 14 }) as DOMRect;
  const above = box(300, 230);
  const below = box(300, 330);
  const beside = box(420, 300);

  it.each([
    { side: "above", others: [], at: { left: "236px", top: "192px" } },
    { side: "below", others: [above], at: { left: "236px", top: "322px" } },
    { side: "to the right", others: [above, below], at: { left: "388px", top: "297px" } },
    { side: "to the left", others: [above, below, beside], at: { left: "84px", top: "297px" } },
  ])("opens $side when that is the first side with no other term under it", async ({ others, at }) => {
    render(
      <>
        <MetricTooltip term="Market Cap" />
        {others.map((_, index) => (
          <MetricTooltip key={index} term={`Term ${index}`} definition="Another term." />
        ))}
      </>
    );
    screen.getAllByRole("button").forEach((trigger, index) => {
      jest.spyOn(trigger, "getBoundingClientRect").mockReturnValue([box(300, 300), ...others][index]);
    });

    fireEvent.mouseEnter(screen.getByRole("button", { name: "What is Market Cap?" }));
    const bubble = await screen.findByRole("tooltip");
    await waitFor(() => expect(bubble).toHaveStyle({ opacity: "1" }));
    expect(bubble).toHaveStyle(at);
  });

  it("keeps the figure it explains in view, even where that means covering another term", async () => {
    render(
      <>
        <div>
          <p><MetricTooltip term="Market Cap" /></p>
          <p>$12B</p>
        </div>
        {[above, beside, box(180, 300)].map((_, index) => (
          <MetricTooltip key={index} term={`Term ${index}`} definition="Another term." />
        ))}
      </>
    );
    screen.getAllByRole("button").forEach((trigger, index) => {
      jest.spyOn(trigger, "getBoundingClientRect").mockReturnValue([box(300, 300), above, beside, box(180, 300)][index]);
    });
    jest.spyOn(Range.prototype, "getBoundingClientRect").mockImplementation(function (this: Range) {
      return this.startContainer.textContent === "$12B" ? below : new DOMRect();
    });

    fireEvent.mouseEnter(screen.getByRole("button", { name: "What is Market Cap?" }));
    const bubble = await screen.findByRole("tooltip");
    await waitFor(() => expect(bubble).toHaveStyle({ opacity: "1" }));
    expect(bubble).toHaveStyle({ left: "236px", top: "192px" });
  });

  it("leaves the screen with a term that has scrolled off it", async () => {
    render(<MetricTooltip term="Market Cap" />);
    const trigger = screen.getByRole("button", { name: "What is Market Cap?" });
    jest.spyOn(trigger, "getBoundingClientRect").mockReturnValue(box(300, -200));
    fireEvent.mouseEnter(trigger);
    const bubble = await screen.findByRole("tooltip");
    await waitFor(() => expect(bubble).toHaveStyle({ opacity: "1" }));
    expect(bubble).toHaveStyle({ left: "236px", top: "-178px" });
  });
});

describe("MetricTooltip text trigger", () => {
  it("reveals the definition on hover over the label itself, with no icon", async () => {
    render(
      <MetricTooltip term="vs ADP" definition="Market ADP minus the consensus rank.">
        vs ADP
      </MetricTooltip>
    );

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    const trigger = screen.getByText("vs ADP");

    fireEvent.mouseEnter(trigger);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Market ADP minus the consensus rank."
    );

    fireEvent.mouseLeave(trigger);
    await waitFor(() => {
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });
  });

  it("keeps the trigger out of the tab order so it stays valid inside an aria-hidden header", () => {
    render(
      <MetricTooltip term="Avg" definition="The mean of the contributing expert ranks.">
        Avg
      </MetricTooltip>
    );

    const trigger = screen.getByText("Avg");
    expect(trigger.tagName).toBe("SPAN");
    expect(trigger).not.toHaveAttribute("tabindex");
  });
});

describe("MetricTooltip token scope", () => {
  it("carries the nearest data-tooltip-scope onto the element it portals, so a route's tokens reach the bubble", async () => {
    render(
      <div data-tooltip-scope="ffb-scope">
        <section>
          <MetricTooltip term="Market ADP" definition="Where the market drafts him." />
        </section>
      </div>
    );

    fireEvent.focus(screen.getByRole("button", { name: "What is Market ADP?" }));

    const bubble = await screen.findByRole("tooltip");
    const portalled = bubble.parentElement as HTMLElement;
    await waitFor(() => expect(portalled).toHaveClass("ffb-scope"));
    // The bubble sits outside the scope's own subtree, which is why the class has to travel with it.
    expect(bubble.closest("[data-tooltip-scope]")).toBeNull();
    expect(portalled).toHaveAttribute("data-c97-surface", "paper");
  });

  it("measures the bubble with that class on, since the route's type decides how tall it is", async () => {
    const height = jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.parentElement?.classList.contains("ffb-scope") ? 100 : 60;
    });
    try {
      render(
        <div data-tooltip-scope="ffb-scope">
          <MetricTooltip term="Market ADP" definition="Where the market drafts him." />
        </div>
      );
      const trigger = screen.getByRole("button", { name: "What is Market ADP?" });
      jest.spyOn(trigger, "getBoundingClientRect").mockReturnValue({ top: 300, bottom: 320, left: 100, width: 40 } as DOMRect);

      fireEvent.focus(trigger);

      // 300 less the 100px bubble and the 8px gap, so it ends above its own term.
      await waitFor(() => expect(screen.getByRole("tooltip")).toHaveStyle({ top: "192px" }));
    } finally {
      height.mockRestore();
    }
  });

  it("adds no class when nothing above the trigger names a scope, so an Investments tooltip is unchanged", async () => {
    render(<MetricTooltip term="Beta (5Y)" />);

    fireEvent.mouseEnter(screen.getByRole("button", { name: "What is Beta (5Y)?" }));

    const bubble = await screen.findByRole("tooltip");
    const portalled = bubble.parentElement as HTMLElement;
    await waitFor(() => expect(bubble).toHaveStyle({ opacity: "1" }));
    expect(portalled).not.toHaveAttribute("class");
    expect(portalled).toHaveAttribute("data-c97-surface", "paper");
  });
});

describe("MetricTooltip trigger kinds", () => {
  it("marks the chip and the text trigger, so a route's stylesheet can fit each to its label", () => {
    render(
      <>
        <MetricTooltip term="Market Cap" />
        <MetricTooltip term="vs ADP" definition="Market ADP minus the consensus rank." focusable>
          vs ADP
        </MetricTooltip>
      </>
    );

    expect(screen.getByRole("button", { name: "What is Market Cap?" })).toHaveAttribute("data-metric-trigger", "chip");
    expect(screen.getByRole("button", { name: "What is vs ADP?" })).toHaveAttribute("data-metric-trigger", "text");
  });
});
