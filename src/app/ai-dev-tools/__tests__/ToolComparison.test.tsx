import { fireEvent, render, screen } from "@testing-library/react";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import { ToolComparison } from "../ToolComparison";
import { parseToolComparisons, TOOL_COMPARISONS_KEY } from "../toolComparisons";

it("asks before it deletes a saved shortlist, and stops saying it was saved", () => {
  localStorage.clear();
  resetBrowserStorageMemory();
  render(<ToolComparison />);
  const saved = () => parseToolComparisons(localStorage.getItem(TOOL_COMPARISONS_KEY) ?? "");
  const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

  fireEvent.change(screen.getByLabelText("Add a tool"), { target: { value: "aider" } });
  fireEvent.change(screen.getByLabelText("Shortlist name"), { target: { value: "Mine" } });
  press("Save shortlist");
  const status = screen.getByText("Saved Mine.");
  expect(status).toHaveAttribute("role", "status");
  // The name is blank again, and a button that is really disabled would let go of the focus it has.
  const save = screen.getByRole("button", { name: "Save shortlist" });
  expect(save).toBeEnabled();
  expect(save).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(save);
  expect(saved()).toHaveLength(1);

  press("Delete Mine");
  expect(saved()).toHaveLength(1);
  press("Keep it");
  expect(screen.getByRole("button", { name: "Delete Mine" })).toHaveFocus();

  press("Delete Mine");
  press("Confirm delete Mine");
  expect(saved()).toEqual([]);
  expect(status).toHaveTextContent("Deleted Mine.");
  expect(screen.getByLabelText("Shortlist name")).toHaveFocus();
});

it("stops at four tools without switching the picker off, and says which tool a remove took", () => {
  localStorage.clear();
  resetBrowserStorageMemory();
  render(<ToolComparison />);
  const picker = screen.getByLabelText("Add a tool");
  for (const id of ["aider", "cursor", "github-copilot", "openai-codex"])
    fireEvent.change(picker, { target: { value: id } });
  expect(picker).toBeEnabled();
  expect(picker).toHaveTextContent(/^Four tools selected$/);

  const remove = (name: string) => {
    const button = screen.getByRole("button", { name: `Remove ${name} from comparison` });
    button.focus();
    fireEvent.click(button);
  };
  remove("Aider");
  const next = screen.getByRole("button", { name: "Remove Cursor from comparison" });
  expect(next).toHaveFocus();
  // An Enter still held from the first remove takes nothing more.
  expect(fireEvent.keyDown(next, { key: "Enter", repeat: true })).toBe(false);
  expect(fireEvent.keyDown(next, { key: "Enter" })).toBe(true);
  expect(screen.getByText("Removed Aider from the comparison.")).toHaveAttribute("role", "status");
  expect(picker).toHaveDisplayValue("Choose a tool");

  for (const name of ["Cursor", "GitHub Copilot", "OpenAI Codex"]) remove(name);
  expect(picker).toHaveFocus();
});
