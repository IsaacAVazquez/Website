import { act, fireEvent, render, screen } from "@testing-library/react";
import { UserTeams } from "../UserTeams";
import { TEAM_RECORDS_KEY } from "../teamRecords";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";

beforeEach(() => { localStorage.clear(); resetBrowserStorageMemory(); });
it("saves a real team, restores progress, merges another tab's name, and creates after removal", () => {
  const view = render(<UserTeams />);
  fireEvent.change(screen.getByLabelText("Team name"), { target: { value: "Payments" } });
  fireEvent.click(screen.getByRole("button", { name: "Save team" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Complete Name the first workflows/ }));
  expect(screen.getByText("1 of 5 steps complete.")).toBeVisible();
  view.unmount(); render(<UserTeams />);
  fireEvent.click(screen.getByRole("button", { name: "Edit Payments" }));
  expect(screen.getByRole("checkbox", { name: /Complete Name the first workflows/ })).toBeChecked();
  const saved = JSON.parse(localStorage.getItem(TEAM_RECORDS_KEY)!);
  const concurrent = JSON.stringify([{ ...saved[0], name: "Platform" }]);
  act(() => { localStorage.setItem(TEAM_RECORDS_KEY, concurrent); window.dispatchEvent(new StorageEvent("storage", { key: TEAM_RECORDS_KEY, newValue: concurrent })); });
  fireEvent.change(screen.getByLabelText("Resolved questions"), { target: { value: "8" } });
  fireEvent.click(screen.getByRole("button", { name: "Save team changes" }));
  expect(screen.getByLabelText("Team name")).toHaveValue("Platform");
  fireEvent.click(screen.getByRole("button", { name: "Remove Platform" }));
  expect(JSON.parse(localStorage.getItem(TEAM_RECORDS_KEY)!)).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Confirm remove Platform" }));
  expect(JSON.parse(localStorage.getItem(TEAM_RECORDS_KEY)!)).toHaveLength(0);
  expect(screen.getByLabelText("Team name")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("Team name"), { target: { value: "New team" } });
  fireEvent.click(screen.getByRole("button", { name: "Save team" }));
  expect(screen.getByRole("button", { name: "Edit New team" })).toBeVisible();
});
it("stops saying the records are saved once the browser refuses a save", () => {
  render(<UserTeams />);
  expect(screen.getByText(/These records are saved in this browser and kept separate/)).toBeVisible();
  const statuses = screen.getAllByRole("status");
  const fail = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota"); });
  fireEvent.change(screen.getByLabelText("Team name"), { target: { value: "Payments" } });
  fireEvent.click(screen.getByRole("button", { name: "Save team" }));
  expect(screen.getByText(/These records are kept separate from the example program/)).toBeVisible();
  expect(screen.queryByText(/saved in this browser/)).not.toBeInTheDocument();
  expect(statuses).toContain(screen.getByText(/Browser storage is unavailable/).parentElement);
  fail.mockRestore();
});
it("keeps the checklist when a layer is unchecked and checked again before saving", () => {
  render(<UserTeams />);
  fireEvent.change(screen.getByLabelText("Team name"), { target: { value: "Payments" } });
  fireEvent.click(screen.getByRole("button", { name: "Save team" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Complete Name the first workflows/ }));
  expect(screen.getByText("1 of 5 steps complete.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Edit Payments" }));
  // Checking a layer again moves it to the end of the list the form holds.
  fireEvent.click(screen.getByRole("checkbox", { name: "Unit" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Unit" }));
  fireEvent.click(screen.getByRole("button", { name: "Save team changes" }));
  expect(screen.getByText("1 of 5 steps complete.")).toBeVisible();
  expect(screen.getByRole("checkbox", { name: /Complete Name the first workflows/ })).toBeChecked();
});
it("sets typing aside for the team that is opened, and gives it back after a save or a cancel", () => {
  render(<UserTeams />);
  const name = screen.getByLabelText("Team name");
  const type = (value: string) => fireEvent.change(name, { target: { value } });
  const press = (button: string) => fireEvent.click(screen.getByRole("button", { name: button }));
  type("Payments"); press("Save team");
  expect(screen.queryByRole("button", { name: "New team" })).not.toBeInTheDocument();
  type("Half typed");
  fireEvent.change(screen.getByLabelText("Resolved questions"), { target: { value: "42" } });

  press("Edit Payments");
  expect(name).toHaveValue("Payments");
  expect(name).toHaveFocus();
  // The form prints the line, and the status under it says the same words without printing them twice.
  const [, spoken] = screen.getAllByText(/^The team you were typing comes back/);
  expect(spoken).toHaveAttribute("role", "status");
  expect(spoken).toHaveClass("sr-only");
  press("Cancel");
  expect(name).toHaveValue("Half typed");
  expect(screen.getByLabelText("Resolved questions")).toHaveValue(42);

  press("Edit Payments");
  type("Payments Core");
  press("Save team changes");
  expect(screen.getByText(/^Updated Payments Core\./)).toHaveTextContent("The team you were typing is back in the form.");
  expect(name).toHaveValue("Half typed");
  // A second Enter finds focus on the form, and a double click is turned away.
  expect(screen.getByRole("form", { name: "Team record" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Save team" }), { detail: 2 });
  expect(JSON.parse(localStorage.getItem(TEAM_RECORDS_KEY)!)).toHaveLength(1);

  // With nothing waiting, a saved edit stays loaded until New team is pressed.
  press("Save team"); press("Edit Payments Core"); press("Save team changes");
  expect(name).toHaveValue("Payments Core");
  press("New team");
  expect(name).toHaveValue("");
  expect(name).toHaveFocus();
});
it("keeps what was typed when another tab removed the team being edited", () => {
  render(<UserTeams />);
  const name = screen.getByLabelText("Team name");
  fireEvent.change(name, { target: { value: "Payments" } });
  fireEvent.click(screen.getByRole("button", { name: "Save team" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit Payments" }));
  fireEvent.change(name, { target: { value: "Payments Core" } });
  act(() => { localStorage.setItem(TEAM_RECORDS_KEY, "[]"); window.dispatchEvent(new StorageEvent("storage", { key: TEAM_RECORDS_KEY, newValue: "[]" })); });
  fireEvent.click(screen.getByRole("button", { name: "Save team changes" }));
  expect(screen.getByText(/^This team was removed in another tab/)).toHaveAttribute("role", "alert");
  expect(name).toHaveValue("Payments Core");
  fireEvent.click(screen.getByRole("button", { name: "Save team" }));
  expect(screen.getByRole("button", { name: "Edit Payments Core" })).toBeVisible();
});
it("adds the next team beside a saved one instead of renaming it", () => {
  render(<UserTeams />);
  for (const name of ["Search Platform", "Payments Core"]) {
    fireEvent.change(screen.getByLabelText("Team name"), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Save team" }));
    expect(screen.getByLabelText("Team name")).toHaveValue("");
  }
  expect(screen.getByRole("button", { name: "Edit Search Platform" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Edit Payments Core" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Onboarding for Payments Core" })).toBeVisible();
});
