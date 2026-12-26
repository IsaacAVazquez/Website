import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RentVsBuyClient } from "../rent-vs-buy-client";
import { RENT_VS_BUY_STORAGE_KEY } from "@/lib/rentVsBuy/persistence";

describe("RentVsBuyClient", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders the calculator with default inputs and a verdict", () => {
    render(<RentVsBuyClient />);

    expect(
      screen.getByRole("heading", { name: "Rent vs. Buy Calculator" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Home price")).toHaveValue(450000);
    // A verdict status is always shown. The saved-scenario workflow keeps an
    // empty status region of its own mounted, so the verdict is picked by class.
    expect(document.querySelector('.rvb-verdict[role="status"]')).toBeInTheDocument();
  });

  it("recomputes and persists when an input changes", async () => {
    render(<RentVsBuyClient />);

    const rent = screen.getByLabelText("Monthly rent");
    fireEvent.change(rent, { target: { value: "5000" } });

    await waitFor(() => {
      expect(screen.getByLabelText("Monthly rent")).toHaveValue(5000);
      const stored = localStorage.getItem(RENT_VS_BUY_STORAGE_KEY);
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored as string).monthlyRent).toBe(5000);
    });

    // High rent should tip the verdict toward buying (shown in the meta chip
    // and the result rail).
    expect(screen.getAllByText("Buying comes out ahead").length).toBeGreaterThan(0);
  });

  it("hydrates a saved input from localStorage", () => {
    localStorage.setItem(
      RENT_VS_BUY_STORAGE_KEY,
      JSON.stringify({ homePrice: 600000, monthlyRent: 900, yearsStaying: 10 }),
    );

    render(<RentVsBuyClient />);
    expect(screen.getByLabelText("Home price")).toHaveValue(600000);
  });

  it("asks before resetting the inputs back to the defaults", async () => {
    render(<RentVsBuyClient />);

    fireEvent.change(screen.getByLabelText("Home price"), { target: { value: "999000" } });
    await waitFor(() => expect(screen.getByLabelText("Home price")).toHaveValue(999000));

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByLabelText("Home price")).toHaveValue(999000);
    // A second Enter presses whatever has focus next, so Cancel has it.
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Home price")).toHaveValue(999000);

    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    // The second half of a double click on Reset.
    fireEvent.click(screen.getByRole("button", { name: "Reset all inputs?" }), { detail: 2 });
    expect(screen.getByLabelText("Home price")).toHaveValue(999000);
    fireEvent.click(screen.getByRole("button", { name: "Reset all inputs?" }));
    await waitFor(() => expect(screen.getByLabelText("Home price")).toHaveValue(450000));
    expect(screen.getByRole("button", { name: "Reset" })).toBeInTheDocument();
  });

  it("hands focus back to Reset when another tab's save closes the question", () => {
    render(<RentVsBuyClient />);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    const newValue = JSON.stringify({ homePrice: 600000 });
    localStorage.setItem(RENT_VS_BUY_STORAGE_KEY, newValue);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: RENT_VS_BUY_STORAGE_KEY, newValue }));
    });
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset" })).toHaveFocus();
  });

  // Typing a price from scratch passes through 8, 85, 850, and 8500, all
  // under the $10,000 floor, which used to flip the verdict on every keystroke.
  it("keeps the verdict on the last price in range while a new price is typed, and clamps on blur", () => {
    render(<RentVsBuyClient />);
    const price = screen.getByLabelText("Home price");
    const verdict = () => document.querySelector('.rvb-verdict[role="status"]')!.textContent;
    const before = verdict();

    for (const typed of ["8", "85", "850", "8500"]) {
      fireEvent.change(price, { target: { value: typed } });
      expect(verdict()).toBe(before);
    }
    expect(JSON.parse(localStorage.getItem(RENT_VS_BUY_STORAGE_KEY) ?? "{}").homePrice ?? 450000).toBe(450000);

    fireEvent.blur(price);
    expect(price).toHaveValue(10000);
  });

  // An iPhone's decimal keypad has no minus key.
  it("asks for the decimal keypad only where a negative is out of range", () => {
    render(<RentVsBuyClient />);
    for (const label of ["Home appreciation", "Rent growth", "Investment return"]) {
      expect(screen.getByLabelText(label)).not.toHaveAttribute("inputmode");
    }
    expect(screen.getByLabelText("Home price")).toHaveAttribute("inputmode", "decimal");
  });

  it("puts the five main inputs ahead of the result and keeps the full disclosure one link away", () => {
    render(<RentVsBuyClient />);
    const verdict = document.querySelector<HTMLElement>('.rvb-verdict[role="status"]')!;
    for (const label of ["Home price", "Monthly rent", "Years staying", "Down payment", "Mortgage rate"]) {
      expect(screen.getByLabelText(label).compareDocumentPosition(verdict) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(verdict.compareDocumentPosition(screen.getByLabelText("Loan term")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const link = screen.getByRole("link", { name: "Assumptions and limits" });
    expect(link).toHaveAttribute("href", "#assumptions-and-limits");
    const disclosure = document.getElementById("assumptions-and-limits");
    expect(disclosure).toHaveTextContent("Educational only, not financial or tax advice.");
    expect(disclosure).toHaveTextContent(/Tax figures are for tax year \d{4}/);
    expect(disclosure).toHaveTextContent(/Freddie Mac 30 year fixed average as of/);
  });
});
