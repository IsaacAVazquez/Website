import React, { useRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { useModal } from "../useModal";

function Panel({ open, lockScroll, resetKey }: { open: boolean; lockScroll?: boolean; resetKey?: string }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useModal(panelRef, open, () => {}, { lockScroll, resetKey });
  return (
    <div ref={panelRef} tabIndex={-1} data-testid="panel">
      <button>{resetKey ?? "inside"}</button>
    </div>
  );
}

describe("useModal", () => {
  afterEach(() => {
    document.body.style.overflow = "";
  });

  it("locks page scroll while open and restores it on close", () => {
    const { rerender } = render(<Panel open />);
    expect(document.body.style.overflow).toBe("hidden");
    rerender(<Panel open={false} />);
    expect(document.body.style.overflow).toBe("");
  });

  it("leaves page scroll alone when lockScroll is false", () => {
    render(<Panel open lockScroll={false} />);
    expect(document.body.style.overflow).toBe("");
  });

  it("moves focus back into the panel when resetKey changes while open", () => {
    const { rerender } = render(<Panel open resetKey="arsenal" />);
    screen.getByRole("button").focus();
    rerender(<Panel open resetKey="chelsea" />);
    expect(document.activeElement).toBe(screen.getByTestId("panel"));
  });

  it("wraps past a tab a roving tablist took out of the Tab order", () => {
    function Tabs() {
      const panelRef = useRef<HTMLDivElement>(null);
      useModal(panelRef, true, () => {});
      return (
        <div ref={panelRef} tabIndex={-1}>
          <button>close</button>
          <button role="tab" tabIndex={0}>
            selected
          </button>
          <button role="tab" tabIndex={-1}>
            other
          </button>
        </div>
      );
    }
    render(<Tabs />);
    screen.getByText("selected").focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByText("close"));
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(screen.getByText("selected"));
  });

  // Safari focuses the nearest focusable ancestor on a click, never the button.
  it("returns focus to the pressed button when the browser focused what holds it", () => {
    const page = (open: boolean) => (
      <>
        <main tabIndex={-1}>
          <button>opener</button>
        </main>
        <Panel open={open} />
      </>
    );
    const { rerender } = render(page(false));
    screen.getByRole("main").focus();
    fireEvent.click(screen.getByText("opener"));
    rerender(page(true));
    expect(document.activeElement).toBe(screen.getByTestId("panel"));
    rerender(page(false));
    expect(document.activeElement).toBe(screen.getByText("opener"));
  });

  // A press on Close in Safari, or beside the panel in any browser, leaves focus on the page's main.
  it("returns focus to the opener when something around it holds focus at the close", () => {
    const page = (open: boolean) => (
      <>
        <main tabIndex={-1}>
          <button>opener</button>
        </main>
        <Panel open={open} />
      </>
    );
    const { rerender } = render(page(false));
    screen.getByText("opener").focus();
    rerender(page(true));
    screen.getByRole("main").focus();
    rerender(page(false));
    expect(document.activeElement).toBe(screen.getByText("opener"));
  });

  // The ladder chart's markers are SVG buttons, which are not HTMLElements.
  it("returns focus to an SVG opener on close", () => {
    const { rerender } = render(
      <>
        <svg>
          <g role="button" tabIndex={0} data-testid="marker" />
        </svg>
        <Panel open={false} />
      </>,
    );
    const marker = screen.getByTestId("marker");
    marker.focus();
    expect(document.activeElement).toBe(marker);

    const withPanel = (open: boolean) => (
      <>
        <svg>
          <g role="button" tabIndex={0} data-testid="marker" />
        </svg>
        <Panel open={open} />
      </>
    );
    rerender(withPanel(true));
    expect(document.activeElement).toBe(screen.getByTestId("panel"));
    rerender(withPanel(false));
    expect(document.activeElement).toBe(marker);
  });
});
