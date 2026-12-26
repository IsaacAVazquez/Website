import { act, fireEvent, render, screen } from "@testing-library/react";
import { StockSearch } from "../StockSearch";

const XOM = {
  symbol: "XOM",
  shortName: "Exxon Mobil Corporation",
  longName: "Exxon Mobil Corporation",
  searchText: "xom exxon mobil corporation",
};
const mockLoad = jest.fn();

jest.mock("@/lib/investmentsClientData", () => ({
  getClientInvestmentsIndex: () => mockLoad(),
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
    mockLoad.mockReset().mockResolvedValue({ entries: [XOM] });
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

  it("takes no suggestion made for older text when Enter comes right after the typing", async () => {
    const onChange = jest.fn();
    render(<StockSearch value="NVDA" onChange={onChange} />);
    const field = screen.getByRole("combobox", { name: "Search stock symbol" });
    await suggest("xo");
    fireEvent.change(field, { target: { value: "costco" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveValue("costco");
  });

  it("keeps what was typed after a pick when the page answers it, and still follows a symbol picked elsewhere", async () => {
    const onChange = jest.fn();
    const { rerender } = render(<StockSearch value="NVDA" onChange={onChange} />);
    const field = screen.getByRole("combobox", { name: "Search stock symbol" });
    const pickThenType = async (typed: string) => {
      await suggest("xom");
      fireEvent.keyDown(field, { key: "Enter" });
      expect(onChange).toHaveBeenLastCalledWith("XOM");
      expect(field).toHaveValue("XOM");
      fireEvent.change(field, { target: { value: typed } });
    };

    await pickThenType("cost");
    rerender(<StockSearch value="XOM" onChange={onChange} />);
    expect(field).toHaveValue("cost");
    rerender(<StockSearch value="SPY" onChange={onChange} />);
    expect(field).toHaveValue("SPY");

    // Leaving the field gives the typing up, so the pick on its way fills it.
    await pickThenType("zzzz");
    fireEvent.blur(field);
    expect(field).toHaveValue("SPY");
    rerender(<StockSearch value="XOM" onChange={onChange} />);
    expect(field).toHaveValue("XOM");
  });

  it("keeps the suggestions out of the Tab order", async () => {
    render(<StockSearch value="NVDA" onChange={() => {}} />);
    await suggest("xo");
    expect(screen.getByRole("option", { name: /XOM/ })).toHaveAttribute("tabindex", "-1");
  });

  it("scrolls the list to the active option and marks it with a bar", async () => {
    // jsdom lays nothing out, so each option gets 50px and the list room for two.
    const options = () => screen.queryAllByRole("option");
    const layout = [
      jest.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
        return options().indexOf(this) * 50;
      }),
      jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(50),
      jest.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(100),
    ];
    mockLoad.mockResolvedValue({ entries: ["XA", "XB", "XC", "XD"].map((symbol) => ({ ...XOM, symbol })) });
    render(<StockSearch value="NVDA" onChange={() => {}} />);
    const list = await suggest("x");
    const press = (key: string) => {
      fireEvent.keyDown(screen.getByRole("combobox"), { key });
      const barred = options().filter((option) => option.style.boxShadow);
      expect(barred).toEqual(options().filter((option) => option.getAttribute("aria-selected") === "true"));
      return [barred.map((option) => option.textContent?.slice(0, 2)).join(), list.scrollTop];
    };

    expect(press("ArrowDown")).toEqual(["XB", 0]);
    expect(press("ArrowDown")).toEqual(["XC", 50]);
    expect(press("ArrowUp")).toEqual(["XB", 50]);
    expect(press("ArrowUp")).toEqual(["XA", 0]);
    expect(press("ArrowUp")).toEqual(["XD", 100]);

    // A longer query can keep the same first option in a list someone scrolled by hand.
    expect(press("ArrowDown")).toEqual(["XA", 0]);
    list.scrollTop = 100;
    await suggest("xo");
    expect(list.scrollTop).toBe(0);
    layout.forEach((spy) => spy.mockRestore());
  });

  it("says when the symbol list is missing and loads it again on request", async () => {
    mockLoad.mockRejectedValueOnce(new Error("offline"));
    render(<StockSearch value="NVDA" onChange={() => {}} />);
    const field = screen.getByRole("combobox", { name: "Search stock symbol" });
    const status = screen.getByRole("status");
    await act(async () => {
      await Promise.resolve();
    });
    // Nothing is said about a field nobody has typed in.
    expect(status).toBeEmptyDOMElement();

    fireEvent.change(field, { target: { value: "xom" } });
    act(() => {
      jest.advanceTimersByTime(250);
    });
    expect(status).toHaveTextContent("The symbol list didn't load.");

    let finish!: (index: unknown) => void;
    mockLoad.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(mockLoad).toHaveBeenCalledTimes(2);
    expect(status).toHaveTextContent("Loading the symbol list…");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(field).toHaveFocus();

    await act(async () => finish({ entries: [XOM] }));
    expect(status).toBeEmptyDOMElement();
    expect(screen.getByRole("option", { name: /XOM/ })).toBeInTheDocument();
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
