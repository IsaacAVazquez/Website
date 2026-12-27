import { fireEvent, render, screen } from "@testing-library/react";
import { RECEIPT_KEY } from "@/lib/siteDiscoveries";
import { clearVisits } from "@/lib/visitReceipt";
import { RegistrationGame } from "../RegistrationGame";
import { VisitReceipt } from "../VisitReceipt";

// jsdom has no canvas renderer. Capture the text and the browser download
// while exercising the actual export handlers and receipt validation.
function capturePrint() {
  const context = { fillRect: jest.fn(), strokeRect: jest.fn(), fillText: jest.fn() };
  jest.spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const png = "data:image/png;base64,AAAA";
  const encode = jest.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(png);
  const downloads: Array<{ filename: string; href: string }> = [];
  jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ filename: this.download, href: this.href });
  });
  return {
    lines: () => context.fillText.mock.calls.map(([text]) => text),
    expectDownload(filename: string) {
      expect(encode).toHaveBeenCalledWith("image/png");
      expect(downloads).toEqual([{ filename, href: png }]);
    },
  };
}

function alignPrint() {
  render(<RegistrationGame />);
  for (const slider of screen.getAllByRole("slider")) {
    fireEvent.change(slider, { target: { value: "0" } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Save souvenir print" }));
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  clearVisits();
});

it("exports only recognized visit labels and quantities, dated in Pacific time", () => {
  jest.useFakeTimers({ now: Date.parse("2026-10-02T01:30:00Z") });
  sessionStorage.setItem(RECEIPT_KEY, JSON.stringify([
    { path: "/writing", count: 3 },
    { path: "/search?q=private", count: 1 },
    { path: "/writing/private-article", count: 1 },
    { path: "/mba-internship-notifications", count: 1 },
    { path: "/about", count: 1 },
  ]));
  const print = capturePrint();
  render(<VisitReceipt />);
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Save receipt as image" }));
  print.expectDownload("visit-receipt.png");
  expect(print.lines()).toContain("October 1, 2026");
  expect(print.lines().filter((line) => line.includes(" x "))).toEqual([
    "3 x Something to read    $0.00",
    "1 x Meet the proprietor    $0.00",
  ]);
  expect(print.lines().join(" ")).not.toMatch(/private|mba-internship|\/writing/);
});

it("clears the receipt for this tab, including the next export", () => {
  sessionStorage.setItem(RECEIPT_KEY, JSON.stringify([{ path: "/about", count: 2 }]));
  const print = capturePrint();
  const view = render(<VisitReceipt />);
  expect(screen.getByText("Qty 2")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Clear receipt" }));
  expect(screen.getByRole("status")).toHaveTextContent("Receipt cleared.");
  expect(sessionStorage.getItem(RECEIPT_KEY)).toBeNull();
  view.unmount();
  render(<VisitReceipt />);
  expect(screen.getByText(/Your next page starts a new receipt/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Save receipt as image" }));
  print.expectDownload("visit-receipt.png");
  expect(print.lines().join(" ")).not.toContain("Meet the proprietor");
});

it("prints both ink layers and the approval line after the puzzle is solved", () => {
  const print = capturePrint();
  alignPrint();
  print.expectDownload("souvenir-print.png");
  const words = ["ONE", "MORE", "SIDE", "PROJECT."];
  expect(print.lines().slice(0, 9)).toEqual([...words, ...words, "APPROVED FOR PRINTING"]);
});

it("offers browser printing when canvas is unavailable without losing the receipt", () => {
  sessionStorage.setItem(RECEIPT_KEY, JSON.stringify([{ path: "/writing", count: 1 }]));
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  render(<VisitReceipt />);
  fireEvent.click(screen.getByRole("button", { name: "Save receipt as image" }));
  expect(screen.getByRole("status")).toHaveTextContent(/still print this page/);
  expect(screen.getByText("Something to read")).toBeVisible();
});

it("clears an export error when the inks are reset", () => {
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  alignPrint();
  expect(screen.getByText(/Image export is unavailable/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Reset inks" }));
  expect(screen.queryByText(/Image export is unavailable/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Save souvenir print" })).toBeNull();
});
