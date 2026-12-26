import { fireEvent, render, screen } from "@testing-library/react";
import { RentScenarios } from "../RentScenarios";
import { createDefaultInput } from "@/lib/rentVsBuy/defaults";
import {
  RENT_SCENARIOS_KEY,
  parseRentScenarios,
} from "@/lib/rentVsBuy/scenarios";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";

beforeEach(() => {
  localStorage.clear();
  resetBrowserStorageMemory();
});
it("saves the inputs, compares a selected scenario, and loads it unchanged", () => {
  const onLoad = jest.fn();
  render(<RentScenarios input={createDefaultInput()} onLoad={onLoad} />);
  fireEvent.click(screen.getByText("Save and compare scenarios"));
  fireEvent.change(screen.getByLabelText("Scenario name"), {
    target: { value: "Oakland" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save current scenario" }),
  );
  expect(
    parseRentScenarios(localStorage.getItem(RENT_SCENARIOS_KEY)!)[0].input,
  ).toEqual(createDefaultInput());
  fireEvent.click(screen.getByLabelText("Compare Oakland"));
  expect(
    screen.getByRole("region", { name: "Scenario comparison" }),
  ).toHaveTextContent("Oakland");
  fireEvent.click(screen.getByRole("button", { name: "Load Oakland" }));
  expect(onLoad).toHaveBeenCalledWith(createDefaultInput());
  fireEvent.click(screen.getByRole("button", { name: "Remove Oakland" }));
  expect(
    parseRentScenarios(localStorage.getItem(RENT_SCENARIOS_KEY)!),
  ).toHaveLength(1);
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm remove Oakland" }),
  );
  expect(parseRentScenarios(localStorage.getItem(RENT_SCENARIOS_KEY)!)).toEqual(
    [],
  );
});
it("confirms a removal under the Save button and moves focus to the next scenario", () => {
  render(<RentScenarios input={createDefaultInput()} onLoad={jest.fn()} />);
  fireEvent.click(screen.getByText("Save and compare scenarios"));
  for (const value of ["Oakland", "Alameda"]) {
    fireEvent.change(screen.getByLabelText("Scenario name"), {
      target: { value },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save current scenario" }),
    );
  }
  const [status] = screen.getAllByRole("status");
  // The status follows the Save button and comes before the saved list.
  expect(
    screen.getByRole("button", { name: "Save current scenario" })
      .compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    status.compareDocumentPosition(screen.getByLabelText("Compare Oakland")) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Remove Oakland" }));
  expect(status).toHaveTextContent("Added Alameda.");
  expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm remove Oakland" }),
  );
  expect(status).toHaveTextContent("Removed Oakland.");
  expect(screen.getByLabelText("Compare Alameda")).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Remove Alameda" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm remove Alameda" }),
  );
  expect(screen.getByLabelText("Scenario name")).toHaveFocus();

  fireEvent.change(screen.getByLabelText("Scenario name"), {
    target: { value: "   " },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save current scenario" }),
  );
  expect(status).toHaveTextContent("Name the scenario to save it.");
});
it("says it added a scenario the browser won't keep, with the reason right under it", () => {
  const refuse = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("quota", "QuotaExceededError");
  });
  render(<RentScenarios input={createDefaultInput()} onLoad={jest.fn()} />);
  fireEvent.click(screen.getByText("Save and compare scenarios"));
  fireEvent.change(screen.getByLabelText("Scenario name"), {
    target: { value: "Oak St." },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save current scenario" }),
  );
  refuse.mockRestore();
  const [status] = screen.getAllByRole("status");
  expect(status).toHaveTextContent("Added Oak St.");
  expect(status.nextElementSibling).toHaveTextContent(
    /^Browser storage is unavailable/,
  );
});
it("keeps Save on at the limit and answers a press with the reason", () => {
  localStorage.setItem(
    RENT_SCENARIOS_KEY,
    JSON.stringify(
      Array.from({ length: 19 }, (_, index) => ({
        id: `s${index}`,
        name: `Plan ${index}`,
        input: createDefaultInput(),
      })),
    ),
  );
  render(<RentScenarios input={createDefaultInput()} onLoad={jest.fn()} />);
  fireEvent.click(screen.getByText("Save and compare scenarios"));
  const [status] = screen.getAllByRole("status");
  for (const [value, message] of [
    ["Twenty", "Added Twenty."],
    ["One more", "Remove a scenario before saving another. The limit is 20."],
  ]) {
    fireEvent.change(screen.getByLabelText("Scenario name"), {
      target: { value },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save current scenario" }),
    );
    expect(status).toHaveTextContent(message);
  }
  expect(
    parseRentScenarios(localStorage.getItem(RENT_SCENARIOS_KEY)!),
  ).toHaveLength(20);
});
it("keeps scenarios saved by another tab when adding a scenario", () => {
  render(<RentScenarios input={createDefaultInput()} onLoad={jest.fn()} />);
  fireEvent.click(screen.getByText("Save and compare scenarios"));
  localStorage.setItem(
    RENT_SCENARIOS_KEY,
    JSON.stringify([
      { id: "other", name: "Other tab", input: createDefaultInput() },
    ]),
  );
  fireEvent.change(screen.getByLabelText("Scenario name"), {
    target: { value: "New" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Save current scenario" }),
  );
  expect(
    parseRentScenarios(localStorage.getItem(RENT_SCENARIOS_KEY)!).map(
      (row) => row.name,
    ),
  ).toEqual(["Other tab", "New"]);
});
it("marks the current value in each sensitivity group and keeps the status regions mounted", () => {
  render(
    <RentScenarios
      input={{ ...createDefaultInput(), yearsStaying: 1 }}
      onLoad={jest.fn()}
    />,
  );
  const table = screen.getByRole("region", { name: "Assumption sensitivity" });
  expect(table).toHaveTextContent("1 year (current)");
  expect(table.querySelectorAll("tbody tr")).toHaveLength(8);
  const regions = screen.getAllByRole("status");
  expect(regions).toHaveLength(2);
  for (const region of regions) expect(region).toBeEmptyDOMElement();
});
