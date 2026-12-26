import { useRef, useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { ConfirmRemove, focusNeighbour } from "../ConfirmRemove";

function List() {
  const [rows, setRows] = useState(["First", "Second"]);
  const fieldRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={fieldRef} aria-label="Name" />
      <ul>
        {rows.map((name) => (
          <li key={name}>
            <ConfirmRemove
              name={name}
              onConfirm={() => setRows((current) => current.filter((row) => row !== name))}
              emptyFocusRef={fieldRef}
            />
          </li>
        ))}
      </ul>
    </>
  );
}

const press = (name: string, detail = 1) =>
  fireEvent.click(screen.getByRole("button", { name }), { detail });

describe("ConfirmRemove", () => {
  it("asks first, moves focus to the keep button, and hands it back", () => {
    render(<List />);
    press("Remove First");
    expect(screen.getByRole("button", { name: "Confirm remove First" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus();
    press("Keep it");
    expect(screen.getByRole("button", { name: "Remove First" })).toHaveFocus();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("does not remove on a double click", () => {
    render(<List />);
    press("Remove First");
    screen.getByRole("button", { name: "Keep it" }).blur();
    press("Confirm remove First", 2);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus();
  });

  it("goes on asking when the second half of the double click that asked lands on the keep button", () => {
    render(<List />);
    press("Remove First");
    press("Keep it", 2);
    expect(screen.getByRole("button", { name: "Confirm remove First" })).toBeVisible();
    press("Keep it");
    expect(screen.getByRole("button", { name: "Remove First" })).toHaveFocus();
  });

  it("moves focus to the keep button of a neighbour that is asking too", () => {
    render(<List />);
    press("Remove First");
    press("Remove Second");
    press("Confirm remove First");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus();
  });

  it("removes on the confirm and moves focus to the neighbouring row, then to the fallback", () => {
    render(<List />);
    press("Remove First");
    press("Confirm remove First");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Remove Second" })).toHaveFocus();
    press("Remove Second");
    press("Confirm remove Second");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByLabelText("Name")).toHaveFocus();
  });
});

describe("focusNeighbour", () => {
  it.each([
    ["a link", <a key="0" href="/source">First</a>],
    ["a dropdown", <select key="0" aria-label="First" />],
    ["a text box", <textarea key="0" aria-label="First" />],
    ["a disclosure", <details key="0"><summary>First</summary></details>],
  ])("lands on %s that comes before the neighbour's button", (_, control) => {
    render(
      <ul>
        <li data-testid="gone"><button type="button" autoFocus>Remove</button></li>
        <li>
          <button type="button" disabled>Off</button>
          {control}
          <button type="button">Remove</button>
        </li>
      </ul>,
    );
    focusNeighbour(screen.getByTestId("gone"), null);
    expect(document.activeElement).toBe(screen.queryByLabelText("First") ?? screen.getByText("First"));
  });

  it("gives the section's heading the focus a menu would open on after a tap in Safari", () => {
    render(
      <section>
        <h2>Teams</h2>
        <select aria-label="Follow a team" />
        <button type="button">Unfollow</button>
      </section>,
    );
    const menu = screen.getByLabelText("Follow a team");
    // Safari leaves a tapped button without focus.
    focusNeighbour(null, menu);
    expect(screen.getByRole("heading")).toHaveFocus();
    screen.getByRole("button").focus();
    focusNeighbour(null, menu);
    expect(menu).toHaveFocus();
  });
});
