import { useRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { mergeTyping, useSharedForm } from "../useSharedForm";
import { useStatusLine } from "../useStatusLine";

const RECORDS: Record<string, string> = { a: "Alpha", b: "Beta" };

function Shared() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [status, say] = useStatusLine();
  const form = useSharedForm({ noun: "note", blank: () => ({ text: "", day: "1" }), say, headingRef });
  return (
    <>
      <h2 ref={headingRef} tabIndex={-1}>
        {form.recordId ? `Edit ${form.recordId}` : "New"}
      </h2>
      <input aria-label="Text" value={form.draft.text} onChange={(event) => form.patch({ text: event.target.value })} />
      <p data-testid="held">{form.heldLine}</p>
      <p data-testid="gone">{form.gone ? "gone" : ""}</p>
      <p data-testid="day">{form.draft.day}</p>
      <p role="status">{status}</p>
      {Object.keys(RECORDS).map((id) => (
        <button key={id} onClick={() => form.open(id, { text: RECORDS[id], day: "1" })}>
          Edit {id}
        </button>
      ))}
      <button onClick={() => form.open("", { text: "", day: "2" })}>New note</button>
      <button onClick={() => form.close("Saved.")}>Save</button>
      <button onClick={() => form.detach()}>Gone</button>
      <button onClick={() => form.release({ day: "9" })}>Other trip</button>
      <button onClick={() => form.forget("a", "Deleted a.")}>Delete a</button>
      <button onClick={() => form.rebase({ day: "3" })}>Day 3</button>
      <button onClick={() => form.patch({ day: "5" })}>Type day 5</button>
      <button onClick={form.reset}>Start over</button>
      {form.canCancel ? <button onClick={() => form.close()}>Cancel</button> : null}
    </>
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (value: string) => fireEvent.change(screen.getByLabelText("Text"), { target: { value } });
const text = () => screen.getByLabelText<HTMLInputElement>("Text").value;
const heading = () => screen.getByRole("heading");

describe("useSharedForm", () => {
  it("sets typing aside for another record, gives it back after a save, and takes focus out of the form", () => {
    render(<Shared />);
    type("half a note");
    press("Edit a");
    expect(text()).toBe("Alpha");
    expect(screen.getByTestId("held")).toHaveTextContent("The note you were typing comes back once this one is saved or canceled.");
    expect(screen.getByRole("status")).toHaveTextContent("comes back once this one is saved or canceled.");
    screen.getByLabelText("Text").focus();
    press("Save");
    expect(text()).toBe("half a note");
    expect(screen.getByRole("status")).toHaveTextContent("Saved. The note you were typing is back in the form.");
    expect(heading()).toHaveTextContent("New");
    expect(heading()).toHaveFocus();
    expect(screen.getByTestId("held")).toBeEmptyDOMElement();
  });

  it("leaves focus alone when nothing comes back, and holds nothing that wasn't typed", () => {
    render(<Shared />);
    press("Day 3");
    press("Edit a");
    press("Edit b");
    type("Beta 2");
    type("Beta");
    press("Edit a");
    expect(screen.getByTestId("held")).toBeEmptyDOMElement();
    screen.getByLabelText("Text").focus();
    press("Save");
    expect(text()).toBe("");
    expect(screen.getByLabelText("Text")).toHaveFocus();
  });

  it("shows the record as it is now when an untouched one is opened again, and keeps typing in one that isn't", () => {
    render(<Shared />);
    press("Edit a");
    RECORDS.a = "Alpha from another tab";
    press("Edit a");
    expect(text()).toBe("Alpha from another tab");
    RECORDS.a = "Alpha";
    type("Alpha 2");
    press("Edit a");
    expect(text()).toBe("Alpha 2");
  });

  it("opens a record on its own typing, so an older draft can't come back over a newer save", () => {
    render(<Shared />);
    press("Edit a");
    type("Alpha 2");
    press("Edit b");
    press("Edit a");
    expect(text()).toBe("Alpha 2");
    expect(screen.getByRole("status")).toHaveTextContent("The note you were typing is back in the form.");
    type("Alpha 3");
    press("Save");
    expect(text()).toBe("");
    expect(heading()).toHaveTextContent("New");
  });

  it("keeps typing as a new record when its own is gone, and drops it when the record is deleted here", () => {
    render(<Shared />);
    press("Edit a");
    press("Gone");
    expect(heading()).toHaveTextContent("New");
    expect(heading()).toHaveFocus();
    expect(screen.getByTestId("gone")).toHaveTextContent("gone");
    // Untouched, but no longer saved anywhere, so it counts as typing.
    press("Edit b");
    expect(screen.getByTestId("held")).not.toBeEmptyDOMElement();
    expect(screen.getByTestId("gone")).toBeEmptyDOMElement();
    press("Save");
    expect(text()).toBe("Alpha");
    expect(screen.getByTestId("gone")).toHaveTextContent("gone");

    press("Edit a");
    type("Alpha 2");
    press("Edit b");
    press("Delete a");
    press("Save");
    expect(text()).toBe("Alpha");
    press("Save");
    expect(text()).toBe("");
  });

  it("offers Cancel for an edit, for one whose record is gone, and while typing is set aside", () => {
    render(<Shared />);
    const cancel = () => screen.queryByRole("button", { name: "Cancel" });
    type("half a note");
    expect(cancel()).toBeNull();
    press("Edit a");
    expect(cancel()).toBeVisible();
    press("Cancel");
    expect(text()).toBe("half a note");
    expect(cancel()).toBeNull();

    press("Start over");
    press("Edit a");
    press("Gone");
    expect(cancel()).toBeVisible();
    press("Cancel");
    expect(text()).toBe("");
  });

  it("takes back the promise to return typing when it starts over", () => {
    render(<Shared />);
    type("half a note");
    press("Edit a");
    press("Start over");
    expect(text()).toBe("");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("turns every edit into a new record when the saved ones are out of reach", () => {
    render(<Shared />);
    press("Edit a");
    type("Alpha 2");
    press("Edit b");
    press("Other trip");
    expect(heading()).toHaveTextContent("New");
    expect(screen.getByTestId("day")).toHaveTextContent("9");
    press("New note");
    press("Save");
    expect(heading()).toHaveTextContent("New");
    expect(text()).toBe("Alpha 2");
    expect(screen.getByTestId("day")).toHaveTextContent("1");
  });

  it("keeps an edit's own day when only the day was typed, and gives a blank record the new one", () => {
    render(<Shared />);
    press("Edit a");
    press("Type day 5");
    press("Other trip");
    press("Other trip");
    expect(text()).toBe("Alpha");
    expect(screen.getByTestId("day")).toHaveTextContent("5");
    press("Start over");
    press("Type day 5");
    press("Other trip");
    expect(screen.getByTestId("day")).toHaveTextContent("9");
  });
});

describe("mergeTyping", () => {
  it("saves the fields that were changed over the record as it is now", () => {
    const opened = { name: "Rioja", price: "20", notes: "" };
    const draft = { ...opened, notes: "cherry" };
    expect(mergeTyping({ draft, opened }, { name: "Rioja", price: "25", notes: "" })).toEqual({
      name: "Rioja",
      price: "25",
      notes: "cherry",
    });
  });
});
