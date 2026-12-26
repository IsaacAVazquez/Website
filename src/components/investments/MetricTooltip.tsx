"use client";

import React from "react";
import { createPortal } from "react-dom";

const METRIC_DEFINITIONS: Record<string, string> = {
  // Valuation, all label variants
  "P/E (TTM)": "Price-to-Earnings (trailing 12 months). How much investors pay per $1 of profit. Lower generally means cheaper.",
  "P/S Ratio": "Price-to-Sales. Market cap divided by annual revenue. Useful when a company isn't yet profitable.",
  "P/B Ratio": "Price-to-Book. Market cap relative to net assets on the balance sheet. Under 1 may signal undervaluation.",
  "PEG Ratio": "Price/Earnings-to-Growth. P/E adjusted for expected growth rate. Under 1 is often considered attractive.",

  // Market & capital
  "Market Cap": "Total market value of all outstanding shares, equal to price multiplied by shares outstanding.",

  // Risk
  "Beta (5Y)": "5-year beta measures volatility relative to the broader market. 1.0 = moves with the market. Above 1 = more volatile.",

  // Margins & returns
  "Net Margin": "Percentage of revenue that becomes net profit after all expenses and taxes.",
  "FCF Margin": "Free Cash Flow margin. Cash generated after capital expenditures, as a percentage of revenue.",
  "Gross Margin": "Revenue minus cost of goods sold, as a percentage of revenue.",
  "Operating Margin": "Operating profit as a percentage of revenue, before interest and taxes.",
  "EBITDA Margin": "Earnings before interest, taxes, depreciation, and amortization, as a percentage of revenue.",
  "Return on Inv. Capital": "Return on Invested Capital. Measures how efficiently the company converts invested capital into profit. Above 10% is generally strong.",
  "Return on Equity (ROE)": "Net income as a percentage of shareholder equity. Measures how effectively management uses equity to generate profit.",
  "Return on Assets (ROA)": "Net income relative to total assets. Measures how efficiently the company uses its assets to generate earnings.",
  "Asset Turnover": "Revenue divided by total assets. Shows how efficiently the company generates revenue from its asset base.",
  "Equity Multiplier": "Total assets divided by shareholder equity. A higher value indicates more financial leverage.",

  "WACC": "Weighted Average Cost of Capital. The estimated blended cost of equity and debt, used as a hurdle rate in valuation and capital allocation.",
};

// Lookup ignores case, so a label can print in sentence case ("Gross margin")
// and still find its definition, and the display text never has to match a key.
const DEFINITIONS_BY_KEY = new Map(
  Object.entries(METRIC_DEFINITIONS).map(([key, text]) => [key.toLowerCase(), text]),
);

interface Props {
  term: string;
  definition?: string;
  /**
   * Renders this as the hover trigger instead of the "?" chip, for headers and
   * labels where an icon would crowd the row. By default a text trigger is
   * hover-only and not focusable, which is only valid inside a decorative
   * `aria-hidden` header whose per-row cells already carry the same wording
   * for screen readers. Pass `focusable` to render it as a real button that
   * opens on keyboard focus and announces via `aria-describedby`.
   */
  children?: React.ReactNode;
  focusable?: boolean;
}

const BUBBLE_WIDTH = 208; // px — the resting bubble width (clamped to viewport)
const VIEWPORT_PAD = 8; // px — keep the bubble this far off any viewport edge
const TRIGGER_GAP = 8; // px, between the trigger and the bubble, which the strip in SIDES spans
const ARROW_INSET = 10; // px, the nearest the arrow comes to a corner of the bubble

// For each side of the trigger the bubble can sit on, the strip that covers the gap between them
// and the arrow that points back at the trigger.
const SIDES = {
  top: {
    strip: "before:inset-x-0 before:top-full before:h-2",
    arrow: "top-full -translate-x-1/2 border-t-[var(--c97-ink)]",
  },
  bottom: {
    strip: "before:inset-x-0 before:bottom-full before:h-2",
    arrow: "bottom-full -translate-x-1/2 border-b-[var(--c97-ink)]",
  },
  right: {
    strip: "before:inset-y-0 before:right-full before:w-2",
    arrow: "right-full -translate-y-1/2 border-r-[var(--c97-ink)]",
  },
  left: {
    strip: "before:inset-y-0 before:left-full before:w-2",
    arrow: "left-full -translate-y-1/2 border-l-[var(--c97-ink)]",
  },
};

interface Spot {
  side: keyof typeof SIDES;
  left: number;
  top: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
/** How much two spans share. */
const shared = (a: number, aEnd: number, b: number, bEnd: number) => Math.max(0, Math.min(aEnd, bEnd) - Math.max(a, b));
/** Where an element's words are, without the empty space beside them. */
const wordsIn = (element: Element) => {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect();
};

// Set when Escape takes a bubble out from under the pointer. The browser then reports the pointer
// entering whatever was beneath, often the same trigger, so hover waits for a real move.
let hoverPaused = false;

// Closes the bubble that the pointer has just left.
let closeLeft: (() => void) | undefined;

/**
 * A "?" affordance that reveals a definition on hover, keyboard focus, or tap.
 *
 * The bubble renders in a portal on the page root so it escapes any ancestor
 * with `overflow: hidden`/`clip` (dense list rows, dashboard cards) that would
 * otherwise clip it, and it is positioned in viewport coordinates and clamped to
 * the viewport. That makes it clip-proof regardless of where the trigger sits,
 * near a screen edge, deep in a scroll container, or inside a transformed row.
 *
 * It opens above the trigger unless there isn't room or something is in the way,
 * and then it takes the side that covers the least of its own label and figure,
 * which it explains, and after that the least of the other terms. The pointer can
 * rest on the open bubble, so a term under it could not be reached.
 *
 * Escape closes the bubble wherever focus is, before a drawer or a row behind it
 * sees the key.
 */
export function MetricTooltip({ term, definition, children, focusable }: Props) {
  const text = definition ?? DEFINITIONS_BY_KEY.get(term.toLowerCase());

  const triggerRef = React.useRef<HTMLElement | null>(null);
  const bubbleRef = React.useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [pos, setPos] = React.useState<(Spot & { arrow: React.CSSProperties }) | null>(null);
  const reactId = React.useId();
  const bubbleId = `metric-tip-${reactId}`;
  const open = hovered || focused;
  // The page root rather than document.body, because the --c97-* tokens only
  // resolve inside it. The bubble only opens after mount, so SSR never reads it.
  const portalTarget =
    typeof document === "undefined" ? null : (document.querySelector(".c97-page") ?? document.body);

  const reposition = React.useCallback(() => {
    const trigger = triggerRef.current;
    const bubble = bubbleRef.current;
    if (!trigger || !bubble) return;
    // The bubble renders on the page root, outside a route that keeps its own tokens and type, so
    // the route names a class that carries them (the fantasy layout sets `ffb-scope`). It goes on
    // before the bubble is measured, since the type decides how tall the bubble is.
    const scope = trigger.closest("[data-tooltip-scope]")?.getAttribute("data-tooltip-scope");
    if (scope) bubble.parentElement?.classList.add(scope);

    const tr = trigger.getBoundingClientRect();
    const bw = bubble.offsetWidth;
    const bh = bubble.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const centerX = tr.left + tr.width / 2;
    const centerY = tr.top + tr.height / 2;
    const across = clamp(centerX - bw / 2, VIEWPORT_PAD, vw - bw - VIEWPORT_PAD);
    const beside = clamp(centerY - ARROW_INSET, VIEWPORT_PAD, vh - bh - VIEWPORT_PAD);

    const below: Spot = { side: "bottom", left: across, top: tr.bottom + TRIGGER_GAP };
    const sides: Spot[] = [
      { side: "top", left: across, top: tr.top - bh - TRIGGER_GAP },
      below,
      { side: "right", left: tr.right + TRIGGER_GAP, top: beside },
      { side: "left", left: tr.left - bw - TRIGGER_GAP, top: beside },
    ];
    // A term that has scrolled off takes its bubble with it, so only the place below it is left.
    const inView = tr.bottom > 0 && tr.top < vh;
    const spots = sides.filter(({ side, left, top }) => {
      const [start, end] = side === "top" || side === "bottom" ? [top, vh - bh] : [left, vw - bw];
      return inView && start >= VIEWPORT_PAD && start <= end - VIEWPORT_PAD;
    });
    const terms = [...document.querySelectorAll("[data-metric-trigger]")]
      .filter((element) => element !== trigger)
      .map((element) => element.getBoundingClientRect());
    // The label the trigger sits in, and after it the figure that the label names.
    let part: Element | null = trigger;
    while (part && !part.nextElementSibling) part = part.parentElement;
    const own: DOMRect[] = [];
    for (; part; part = part.nextElementSibling) own.push(wordsIn(part));

    const covered = ({ left, top }: Spot, boxes: DOMRect[]) =>
      boxes.reduce(
        (area, b) => area + shared(left, left + bw, b.left, b.right) * shared(top, top + bh, b.top, b.bottom),
        0
      );
    const least = (boxes: DOMRect[]) => (a: Spot, b: Spot) => covered(a, boxes) - covered(b, boxes);
    const [spot = below] = spots.sort(least(terms)).sort(least(own));

    // Keep the arrow pointing at the trigger even after the bubble is clamped.
    const arrow =
      spot.side === "top" || spot.side === "bottom"
        ? { left: clamp(centerX - spot.left, ARROW_INSET, bw - ARROW_INSET) }
        : { top: clamp(centerY - spot.top, ARROW_INSET, bh - ARROW_INSET) };

    setPos({ ...spot, arrow });
  }, []);

  // Measure once the bubble is in the DOM, and keep it pinned to the trigger
  // while open as the page scrolls or resizes (capture:true catches scrolls in
  // any nested container). useEffect (not useLayoutEffect) keeps this SSR-safe;
  // the bubble stays invisible until `pos` is set, so there's no flash.
  React.useEffect(() => {
    if (!open) return;

    reposition();
    const handle = () => reposition();
    // Escape closes the bubble and leaves focus where it is. It is caught on its way down from the
    // window, so it works wherever focus is and a dialog behind the bubble never sees it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (bubbleRef.current?.matches(":hover")) {
        hoverPaused = true;
        window.addEventListener("mousemove", () => { hoverPaused = false; }, { once: true });
      }
      setHovered(false);
      setFocused(false);
    };
    window.addEventListener("scroll", handle, true);
    window.addEventListener("resize", handle);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("scroll", handle, true);
      window.removeEventListener("resize", handle);
      window.removeEventListener("keydown", onKeyDown, true);
      // The next bubble stays invisible until it has been measured.
      setPos(null);
    };
  }, [open, reposition]);

  if (!text) return null;

  // The trigger often sits inside a larger clickable row, so clicks/keys are
  // stopped from bubbling to that parent.
  const swallow = (event: { stopPropagation: () => void }) => event.stopPropagation();

  // Enter or Space brings back a bubble that Escape closed. An Escape that gets this far had no
  // bubble to close, so it is not stopped and the dialog or row around the trigger gets it.
  const onTriggerKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") return;
    swallow(event);
    if (event.key === "Enter" || event.key === " ") setFocused(true);
  };

  // Shared by the trigger and the bubble. A bubble the pointer has left stays for a moment, since the
  // straight line to it can cross the page, and it closes at once when the pointer enters another term.
  const hover = {
    onMouseEnter: () => {
      closeLeft?.();
      if (!hoverPaused) setHovered(true);
    },
    onMouseLeave: () => {
      const timer = setTimeout(() => setHovered(false), 150);
      closeLeft = () => {
        clearTimeout(timer);
        setHovered(false);
      };
    },
  };

  const bubble =
    portalTarget && open
      ? createPortal(
          <span data-c97-surface="paper" style={{ display: "contents" }}>
          <span
            ref={bubbleRef}
            role="tooltip"
            id={bubbleId}
            {...hover}
            onClick={swallow}
            // A press on the bubble leaves focus where it is, which is often inside a dialog.
            onMouseDown={(event) => event.preventDefault()}
            style={{
              padding: "var(--c97-sp-1)",
              position: "fixed",
              left: pos ? pos.left : 0,
              top: pos ? pos.top : 0,
              width: `min(${BUBBLE_WIDTH}px, calc(100vw - ${VIEWPORT_PAD * 2}px))`,
              opacity: pos ? 1 : 0,
              // Over every overlay, since fantasy opens this inside its drawers and sheets.
              zIndex: "calc(var(--c97-z-sheet) + 1)",
            }}
            // The strip over the gap keeps the bubble open while the pointer crosses to it.
            className={`bg-[var(--c97-ink)] text-2xs leading-snug text-[var(--c97-surface)] before:absolute before:content-[''] motion-safe:transition-opacity motion-safe:duration-150 ${
              SIDES[pos?.side ?? "top"].strip
            }`}
          >
            {text}
            {pos && (
              <span
                aria-hidden="true"
                style={pos.arrow}
                className={`absolute border-4 border-transparent ${SIDES[pos.side].arrow}`}
              />
            )}
          </span>
          </span>,
          portalTarget
        )
      : null;

  if (children !== undefined) {
    if (focusable) {
      return (
        <>
          <button
            ref={(element) => {
              triggerRef.current = element;
            }}
            type="button"
            // A route's stylesheet reads this to fit the trigger to the label it sits in.
            data-metric-trigger="text"
            aria-label={`What is ${term}?`}
            aria-describedby={open ? bubbleId : undefined}
            onClick={swallow}
            {...hover}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={onTriggerKeyDown}
            className="relative m-0 cursor-help border-0 bg-transparent p-0 text-inherit underline decoration-dotted decoration-from-font underline-offset-[3px] after:absolute after:-inset-x-1 after:-inset-y-[14px] after:content-['']"
          >
            {children}
          </button>
          {bubble}
        </>
      );
    }
    return (
      <>
        <span
          ref={(element) => {
            triggerRef.current = element;
          }}
          className="cursor-help underline decoration-dotted decoration-from-font underline-offset-[3px]"
          {...hover}
        >
          {children}
        </span>
        {bubble}
      </>
    );
  }

  return (
    <span className="relative ml-0.5 inline-flex h-4 w-4 items-center align-middle">
      <button
        ref={(element) => {
          triggerRef.current = element;
        }}
        type="button"
        data-metric-trigger="chip"
        aria-label={`What is ${term}?`}
        aria-describedby={open ? bubbleId : undefined}
        onClick={swallow}
        {...hover}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={onTriggerKeyDown}
        className="pointer-events-auto absolute left-1/2 top-1/2 flex min-h-touch min-w-touch -translate-x-1/2 -translate-y-1/2 cursor-help items-center justify-center"
      >
        <span className="flex h-4 w-4 items-center justify-center bg-[var(--c97-panel)] text-3xs font-bold leading-none text-[var(--c97-ink-2)] border border-[var(--c97-rule)]">
          ?
        </span>
      </button>
      {bubble}
    </span>
  );
}
