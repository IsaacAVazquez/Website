import { fireEvent, render, screen } from "@testing-library/react";
import { tabFromText } from "../tabFromText";

let stop: () => void;
beforeEach(() => { stop = tabFromText(); });
afterEach(() => stop());

/** Focuses the element as a click on its text does, with the selection inside `held`. */
function clickInto(focused: HTMLElement, held: HTMLElement) {
  focused.focus();
  const selection = window.getSelection() as Selection;
  selection.collapse(held.firstChild, 3);
  return selection;
}

it("drops the selection a click left in a focused heading, only when Tab leaves it", () => {
  render(<h2 tabIndex={-1}>The stops</h2>);
  const heading = screen.getByRole("heading");
  const selection = clickInto(heading, heading);

  fireEvent.keyDown(heading, { key: "Shift" });
  expect(selection.rangeCount).toBe(1);
  fireEvent.keyDown(heading, { key: "Tab" });
  expect(selection.rangeCount).toBe(0);
});

it("leaves a selection in main, where Tab starts from it, and one elsewhere on the page", () => {
  render(
    <main tabIndex={-1}>
      <p>Some words to select</p>
      <h2 tabIndex={-1}>The stops</h2>
    </main>,
  );
  const words = screen.getByText("Some words to select");

  fireEvent.keyDown(document.body, { key: "Tab" });
  expect(clickInto(screen.getByRole("main"), words).rangeCount).toBe(1);
  fireEvent.keyDown(screen.getByRole("main"), { key: "Tab" });
  expect(window.getSelection()?.rangeCount).toBe(1);

  clickInto(screen.getByRole("heading"), words);
  fireEvent.keyDown(screen.getByRole("heading"), { key: "Tab" });
  expect(window.getSelection()?.rangeCount).toBe(1);
});
