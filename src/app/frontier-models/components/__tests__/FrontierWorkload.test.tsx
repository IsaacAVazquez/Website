import { fireEvent, render, screen, within } from "@testing-library/react";
import { FrontierWorkload } from "../FrontierWorkload";
import { MODELS } from "./fixtures/models";
import {
  DEFAULT_FRONTIER_WORKLOAD,
  FRONTIER_COMPARISONS_KEY,
  parseFrontierComparisons,
} from "@/lib/frontierWorkload";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";

const props = {
  models: MODELS,
  snapshotGeneratedAt: "2026-10-23T07:30:00.000Z",
  factsAsOf: "2026-10-23",
  reviewIsOverdue: false,
};
const saved = {
  id: "old",
  name: "Earlier workload",
  input: DEFAULT_FRONTIER_WORKLOAD,
  modelIds: ["retired-model"],
  savedAt: "2026-10-22T12:00:00.000Z",
  snapshotGeneratedAt: "2026-10-21T07:30:00.000Z",
};

beforeEach(() => {
  localStorage.clear();
  resetBrowserStorageMemory();
});
afterEach(() => {
  jest.restoreAllMocks();
});

it("compares one workload, saves its model choices, and restores it after remount", () => {
  const { unmount } = render(<FrontierWorkload {...props} />);
  fireEvent.change(screen.getByLabelText("Add a model"), {
    target: { value: "alpha" },
  });
  fireEvent.change(screen.getByLabelText("Add a model"), {
    target: { value: "bravo" },
  });
  const comparison = within(
    screen.getByRole("region", { name: "Workload comparison" }),
  );
  expect(comparison.getByRole("row", { name: /Alpha/ })).toHaveTextContent(
    "$75.00",
  );
  expect(comparison.getByRole("row", { name: /Bravo/ })).toHaveTextContent(
    "Price unavailable",
  );
  fireEvent.change(screen.getByLabelText("Monthly requests"), {
    target: { value: "20000" },
  });
  fireEvent.change(screen.getByLabelText("Comparison name"), {
    target: { value: "Support replies" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save comparison" }));
  const [record] = parseFrontierComparisons(
    localStorage.getItem(FRONTIER_COMPARISONS_KEY)!,
  );
  expect(record.input.monthlyRequests).toBe(20000);
  expect(record.modelIds).toEqual(["alpha", "bravo"]);
  expect(record.snapshotGeneratedAt).toBe(props.snapshotGeneratedAt);
  unmount();
  render(<FrontierWorkload {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Load Support replies" }));
  expect(screen.getByLabelText("Monthly requests")).toHaveValue(20000);
  expect(
    screen.getByRole("region", { name: "Workload comparison" }),
  ).toHaveTextContent("$150.00");
  fireEvent.click(
    screen.getByRole("button", { name: "Remove saved Support replies" }),
  );
  expect(
    parseFrontierComparisons(localStorage.getItem(FRONTIER_COMPARISONS_KEY)!),
  ).toHaveLength(1);
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm remove saved Support replies" }),
  );
  expect(
    parseFrontierComparisons(localStorage.getItem(FRONTIER_COMPARISONS_KEY)!),
  ).toEqual([]);
  expect(screen.getByLabelText("Comparison name")).toHaveFocus();
});

it("prints two decimals from a dollar up and as many as four below it", () => {
  // $1.25 a million in and $10 a million out.
  render(<FrontierWorkload {...props} />);
  fireEvent.change(screen.getByLabelText("Add a model"), {
    target: { value: "alpha" },
  });
  const costs = (requests: string, input: string, output: string) => {
    for (const [label, value] of [
      ["Monthly requests", requests],
      ["Input tokens per request", input],
      ["Output tokens per request", output],
    ])
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    return within(screen.getByRole("row", { name: /Alpha/ }))
      .getAllByRole("cell")
      .slice(0, 3)
      .map((cell) => cell.textContent?.match(/^\$[\d,]+\.\d+/)?.[0]);
  };
  // 3.375 and 1.875 round, and 1.50 keeps its zero.
  expect(costs("1500", "1000", "100")).toEqual(["$3.38", "$1.88", "$1.50"]);
  expect(costs("1", "500", "100")).toEqual(["$0.0016", "$0.0006", "$0.001"]);
  expect(costs("0", "0", "0")).toEqual(["$0.00", "$0.00", "$0.00"]);
});

it("explains unmet requirements and prevents saving incomplete numeric inputs", () => {
  render(<FrontierWorkload {...props} />);
  fireEvent.change(screen.getByLabelText("Add a model"), {
    target: { value: "alpha" },
  });
  fireEvent.click(screen.getByLabelText("Audio"));
  expect(
    screen.getByRole("region", { name: "Workload comparison" }),
  ).toHaveTextContent("Audio support is not listed.");
  fireEvent.change(screen.getByLabelText("Input tokens per request"), {
    target: { value: "" },
  });
  expect(screen.getByText(/Enter whole numbers/)).toBeVisible();
  expect(screen.getByLabelText("Input tokens per request")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(screen.getByLabelText("Monthly requests")).toHaveAttribute(
    "aria-invalid",
    "false",
  );
  expect(
    screen.getByRole("button", { name: "Save comparison" }),
  ).toHaveAttribute("aria-disabled", "true");
  expect(
    screen.queryByRole("region", { name: "Workload comparison" }),
  ).not.toBeInTheDocument();
});

it("limits model choices to four and makes room when a model is removed", () => {
  const models = Array.from({ length: 5 }, (_, index) => ({
    ...MODELS[0],
    id: `model-${index}`,
    name: `Model ${index}`,
  }));
  render(<FrontierWorkload {...props} models={models} />);
  for (let index = 0; index < 4; index++) {
    fireEvent.change(screen.getByLabelText("Add a model"), {
      target: { value: `model-${index}` },
    });
  }
  // It says so and stays on, since a picker that switches itself off lets go of the focus it has.
  expect(screen.getByLabelText("Add a model")).toBeEnabled();
  expect(screen.getByLabelText("Add a model")).toHaveTextContent(
    /^Four models selected$/,
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove model Model 0" }));
  const next = screen.getByRole("link", {
    name: "Provider documentation for Model 1",
  });
  expect(next).toHaveFocus();
  // An Enter still held from the remove opens nothing.
  expect(fireEvent.keyDown(next, { key: "Enter", repeat: true })).toBe(false);
  expect(fireEvent.keyDown(next, { key: "Enter" })).toBe(true);
  const said = screen.getByText("Removed Model 0 from the comparison.");
  expect(said).toHaveAttribute("role", "status");
  fireEvent.change(screen.getByLabelText("Add a model"), {
    target: { value: "model-4" },
  });
  expect(said).toBeEmptyDOMElement();
  expect(
    screen.getByRole("region", { name: "Workload comparison" }),
  ).toHaveTextContent("Model 4");
});

it("reads the latest saved collection before applying the twenty-record limit", () => {
  render(<FrontierWorkload {...props} />);
  localStorage.setItem(
    FRONTIER_COMPARISONS_KEY,
    JSON.stringify(
      Array.from({ length: 20 }, (_, index) => ({
        ...saved,
        id: `saved-${index}`,
      })),
    ),
  );
  fireEvent.change(screen.getByLabelText("Add a model"), {
    target: { value: "alpha" },
  });
  fireEvent.change(screen.getByLabelText("Comparison name"), {
    target: { value: "One too many" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save comparison" }));
  expect(
    parseFrontierComparisons(localStorage.getItem(FRONTIER_COMPARISONS_KEY)!),
  ).toHaveLength(20);
  expect(
    screen.getByText(/Remove a saved comparison before adding another/),
  ).toBeVisible();
});

it("retains retired models and explains recalculation with the displayed dataset", () => {
  localStorage.setItem(FRONTIER_COMPARISONS_KEY, JSON.stringify([saved]));
  render(<FrontierWorkload {...props} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Load Earlier workload" }),
  );
  expect(
    screen.getByRole("region", { name: "Workload comparison" }),
  ).toHaveTextContent("retired-model");
  expect(
    screen.getByText(/This model is no longer in the dataset on this page/),
  ).toBeVisible();
  expect(
    screen.getByText(/Recalculated with the prices on this page/),
  ).toBeVisible();
  const remove = screen.getByRole("button", {
    name: "Remove model retired-model",
  });
  remove.focus();
  fireEvent.click(remove);
  expect(screen.getByText(/Add a model to compare/)).toBeVisible();
  expect(screen.getByLabelText("Add a model")).toHaveFocus();
});

it("preserves a comparison saved in another tab and reports storage write failures", () => {
  render(<FrontierWorkload {...props} />);
  localStorage.setItem(FRONTIER_COMPARISONS_KEY, JSON.stringify([saved]));
  fireEvent.change(screen.getByLabelText("Add a model"), {
    target: { value: "alpha" },
  });
  fireEvent.change(screen.getByLabelText("Comparison name"), {
    target: { value: "New comparison" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save comparison" }));
  expect(
    parseFrontierComparisons(
      localStorage.getItem(FRONTIER_COMPARISONS_KEY)!,
    ).map((item) => item.name),
  ).toEqual(["Earlier workload", "New comparison"]);
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Full", "QuotaExceededError");
  });
  fireEvent.change(screen.getByLabelText("Comparison name"), {
    target: { value: "Memory comparison" },
  });
  const statuses = screen.getAllByRole("status");
  fireEvent.click(screen.getByRole("button", { name: "Save comparison" }));
  expect(screen.getByText(/Browser storage is unavailable/)).toBeVisible();
  // A status element added together with its words may not be read out.
  expect(statuses).toContain(screen.getByText(/Browser storage is unavailable/).parentElement);
  expect(
    screen.getByRole("button", { name: "Load Memory comparison" }),
  ).toBeVisible();
});
