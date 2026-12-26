import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OfferComparisonClient } from "../offer-comparison-client";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";

const verdict = () => document.querySelector(".ofr-verdict")!.textContent;
const offer = (index: number) => document.querySelector<HTMLElement>(`fieldset[data-offer="${index}"]`)!;
const field = (index: number, label: string) => within(offer(index)).getByLabelText(label);

describe("OfferComparisonClient", () => {
  beforeEach(() => {
    localStorage.clear();
    resetBrowserStorageMemory();
  });

  // A third offer outgrows a phone, so each table scrolls in a region a keyboard can reach.
  it("names both result tables as focusable regions", () => {
    render(<OfferComparisonClient />);

    for (const name of ["Total pay by year", "Where the 4 years come from"]) {
      expect(screen.getByRole("region", { name })).toHaveAttribute("tabindex", "0");
    }
  });

  it("asks before it removes an offer, and moves focus to the new offer after an add and to the next one after a remove", async () => {
    const user = userEvent.setup();
    render(<OfferComparisonClient />);

    await user.click(screen.getByRole("button", { name: "Add an offer" }));
    expect(screen.getByLabelText("Offer 3 name")).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Remove Offer B" }));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(screen.getByLabelText("Offer 2 name")).toHaveValue("Offer B");

    await user.click(screen.getByRole("button", { name: "Confirm remove Offer B" }));
    expect(screen.getByLabelText("Offer 2 name")).toHaveFocus();
    expect(screen.getByLabelText("Offer 2 name")).toHaveValue("Offer C");
  });

  it("names each Remove button for its offer", async () => {
    const user = userEvent.setup();
    render(<OfferComparisonClient />);
    await user.click(screen.getByRole("button", { name: "Add an offer" }));

    expect(screen.getAllByRole("button", { name: /^Remove / }).map((button) => button.getAttribute("aria-label"))).toEqual([
      "Remove Offer A",
      "Remove Offer B",
      "Remove Offer C",
    ]);
  });

  it("never gives a new offer a name that is already printed", async () => {
    const user = userEvent.setup();
    render(<OfferComparisonClient />);
    const names = () => screen.getAllByLabelText(/^Offer \d name$/).map((input) => (input as HTMLInputElement).value);
    await user.click(screen.getByRole("button", { name: "Add an offer" }));
    await user.click(screen.getByRole("button", { name: "Remove Offer A" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove Offer A" }));

    await user.click(screen.getByRole("button", { name: "Add an offer" }));
    expect(names()).toEqual(["Offer B", "Offer C", "Offer A"]);
    expect(screen.getByLabelText("Offer 3 name")).toHaveFocus();
  });

  it("asks before Reset replaces the offers, and Cancel keeps them", async () => {
    const user = userEvent.setup();
    render(<OfferComparisonClient />);
    const name = screen.getByLabelText("Offer 1 name");
    fireEvent.change(name, { target: { value: "Stripe" } });

    await user.click(screen.getByRole("button", { name: "Reset" }));
    // A second Enter presses whatever has focus next, so Cancel has it.
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    // The second half of a double click on Reset.
    fireEvent.click(screen.getByRole("button", { name: "Reset to the example offers?" }), { detail: 2 });
    expect(screen.getByLabelText("Offer 1 name")).toHaveValue("Stripe");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Reset" })).toHaveFocus();
    expect(screen.getByLabelText("Offer 1 name")).toHaveValue("Stripe");

    await user.click(screen.getByRole("button", { name: "Reset" }));
    await user.click(screen.getByRole("button", { name: "Reset to the example offers?" }));
    expect(screen.getByLabelText("Offer 1 name")).toHaveValue("Offer A");
    expect(screen.getByRole("button", { name: "Reset" })).toHaveFocus();
  });

  // An iPhone's decimal keypad has no minus key.
  it("asks for the decimal keypad only where a negative is out of range", () => {
    render(<OfferComparisonClient />);
    expect(field(0, "Stock price change")).not.toHaveAttribute("inputmode");
    expect(field(0, "Base salary")).toHaveAttribute("inputmode", "decimal");
  });

  it("calls a tie a tie and asks for a salary when every offer is empty", () => {
    render(<OfferComparisonClient />);
    const labels = ["Base salary", "Target bonus", "Signing bonus", "Equity grant", "Retirement match"];

    for (const label of labels) {
      fireEvent.change(field(1, label), { target: { value: (field(0, label) as HTMLInputElement).value } });
    }
    fireEvent.change(field(1, "Stock price change"), { target: { value: (field(0, "Stock price change") as HTMLInputElement).value } });
    fireEvent.change(field(1, "Yearly raise"), { target: { value: (field(0, "Yearly raise") as HTMLInputElement).value } });
    fireEvent.change(field(1, "Vesting by year"), { target: { value: (field(0, "Vesting by year") as HTMLSelectElement).value } });
    expect(verdict()).toBe("These offers pay the same over 4 years.");

    for (const index of [0, 1]) for (const label of labels) fireEvent.change(field(index, label), { target: { value: "0" } });
    expect(verdict()).toBe("Enter a base salary for at least one offer to compare them.");
  });

  it("keeps the result on the last value in range while an out-of-range value is typed, and clamps on blur", () => {
    render(<OfferComparisonClient />);
    const before = verdict();
    const base = field(0, "Base salary");

    fireEvent.change(base, { target: { value: "99999999" } });
    expect(base).toHaveValue(99999999);
    expect(screen.getByText("Between 0 and 5,000,000")).toBeVisible();
    expect(verdict()).toBe(before);

    fireEvent.blur(base);
    expect(base).toHaveValue(5000000);
    expect(verdict()).not.toBe(before);
  });
});
