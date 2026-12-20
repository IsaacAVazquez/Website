import { act } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { StockSearch } from "../StockSearch";

jest.mock("@/lib/investmentsClientData", () => ({
  getClientInvestmentsIndex: () =>
    Promise.resolve({
      entries: [
        {
          symbol: "XOM",
          shortName: "Exxon Mobil Corporation",
          longName: "Exxon Mobil Corporation",
          searchText: "xom exxon mobil corporation",
        },
      ],
    }),
}));

/** Server HTML, then text typed into it, then React, then the index and the debounce. */
async function hydrateOver(typed: string | null, value = "") {
  const container = document.createElement("div");
  document.body.appendChild(container);
  container.innerHTML = renderToString(<StockSearch value={value} onChange={() => {}} />);
  const input = container.querySelector("input")!;
  if (typed !== null) {
    input.focus();
    input.value = typed;
  }
  let root!: Root;
  await act(async () => {
    root = hydrateRoot(container, <StockSearch value={value} onChange={() => {}} />);
  });
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  return { container, input, root };
}

describe("StockSearch typed into before hydration", () => {
  let current: Awaited<ReturnType<typeof hydrateOver>> | undefined;

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    act(() => current?.root.unmount());
    current?.container.remove();
    jest.useRealTimers();
  });

  it("keeps the text and opens its suggestions", async () => {
    current = await hydrateOver("xo");
    expect(current.input).toHaveValue("xo");
    expect(document.querySelector('[role="listbox"]')).toHaveTextContent("XOM");
  });

  it("keeps text typed over a symbol the page arrived with, until the symbol changes", async () => {
    current = await hydrateOver("xo", "NVDA");
    expect(current.input).toHaveValue("xo");
    act(() => current!.root.render(<StockSearch value="SPY" onChange={() => {}} />));
    expect(current.input).toHaveValue("SPY");
  });

  it("leaves an untouched box on the page's symbol with no list open", async () => {
    current = await hydrateOver(null, "XOM");
    expect(current.input).toHaveValue("XOM");
    expect(document.querySelector('[role="listbox"]')).toBeNull();
  });
});
