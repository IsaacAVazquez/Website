import { act, fireEvent, render, screen } from "@testing-library/react";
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

/** Types a query and waits out the index load and the 200ms input debounce. */
async function suggest(query: string) {
  await act(async () => {
    await Promise.resolve();
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Search stock symbol" }), { target: { value: query } });
  act(() => {
    jest.advanceTimersByTime(250);
  });
  return screen.getByRole("listbox", { name: "Symbol suggestions" });
}

describe("StockSearch suggestion list", () => {
  it("keeps multiple search fields and suggestion targets distinct", async () => {
    render(<><StockSearch value="NVDA" onChange={() => {}} /><StockSearch value="SPY" label="Alternative stock" onChange={() => {}} /></>);
    const primary = screen.getByRole("combobox", { name: "Search stock symbol" });
    const alternative = screen.getByRole("combobox", { name: "Alternative stock" });
    expect(primary.id).not.toBe(alternative.id);
    expect(primary.getAttribute("aria-controls")).not.toBe(alternative.getAttribute("aria-controls"));
    await act(async () => { await Promise.resolve(); });
  });
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("portals into the root a route marks for it, ahead of the page root", async () => {
    render(
      <div className="c97-page">
        <div data-stock-search-portal="" data-testid="route-root">
          <StockSearch value="NVDA" onChange={() => {}} />
        </div>
      </div>
    );

    expect(screen.getByTestId("route-root")).toContainElement(await suggest("xo"));
  });

  it("portals into the page root where no route marks one", async () => {
    render(
      <div className="c97-page" data-testid="page-root">
        <div data-testid="tool">
          <StockSearch value="NVDA" onChange={() => {}} />
        </div>
      </div>
    );

    const list = await suggest("xo");
    expect(screen.getByTestId("page-root")).toContainElement(list);
    expect(screen.getByTestId("tool")).not.toContainElement(list);
  });

  it("takes a covered ticker on leaving the field and puts the last one back for anything else", async () => {
    const onChange = jest.fn();
    render(<StockSearch value="NVDA" onChange={onChange} />);
    const field = screen.getByRole("combobox", { name: "Search stock symbol" });

    await suggest("xom");
    fireEvent.blur(field);
    expect(onChange).toHaveBeenCalledWith("XOM");
    expect(field).toHaveValue("XOM");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    onChange.mockClear();
    fireEvent.change(field, { target: { value: "zzzz" } });
    fireEvent.blur(field);
    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveValue("NVDA");
  });

  it("keeps the suggestions out of the Tab order", async () => {
    render(<StockSearch value="NVDA" onChange={() => {}} />);
    await suggest("xo");
    expect(screen.getByRole("option", { name: /XOM/ })).toHaveAttribute("tabindex", "-1");
  });

  it("answers a search for Isaac with a novelty line and never selects a symbol", async () => {
    const onChange = jest.fn();
    render(<StockSearch value="NVDA" onChange={onChange} />);
    await act(async () => {
      await Promise.resolve();
    });
    const field = screen.getByRole("combobox", { name: "Search stock symbol" });
    const type = (value: string) => {
      fireEvent.change(field, { target: { value } });
      act(() => {
        jest.advanceTimersByTime(250);
      });
    };

    type(" Isaac ");
    expect(screen.getByText(/isn't listed on any exchange/)).toBeVisible();
    expect(screen.getByRole("link", { name: "contact page" })).toHaveAttribute("href", "/contact");
    expect(screen.queryByText(/curated set of tickers/)).not.toBeInTheDocument();
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
    // Tabbing on to the link keeps the line it sits in.
    fireEvent.blur(field);
    act(() => {
      jest.advanceTimersByTime(250);
    });
    expect(screen.getByRole("link", { name: "contact page" })).toBeVisible();

    // One letter more is an ordinary miss, with the ordinary hint.
    type("isaacs");
    expect(screen.queryByText(/isn't listed on any exchange/)).not.toBeInTheDocument();
    expect(screen.getByText(/curated set of tickers/)).toBeVisible();
  });
});
