import { fireEvent } from "@testing-library/react";
import { ignoreSecondPress, isSecondPress } from "../doublePress";

// jsdom has no PointerEvent, and its events all carry the time they were made.
function press(pointerType: string, at: number, x = 100) {
  const event = Object.assign(new MouseEvent("pointerdown", { bubbles: true, clientX: x, clientY: 100 }), { pointerType });
  Object.defineProperty(event, "timeStamp", { value: at });
  fireEvent(document.body, event);
  if (pointerType === "touch") fireEvent.click(document.body, { detail: 1 });
}

describe("isSecondPress", () => {
  it("counts a mouse's clicks and never a key's", () => {
    press("mouse", 1000);
    press("mouse", 1100);
    expect(isSecondPress({ detail: 1 })).toBe(false);
    expect(isSecondPress({ detail: 2 })).toBe(true);
    expect(isSecondPress({ detail: 0 })).toBe(false);
  });

  it("judges a tap by the one before it, since Safari and Firefox call both a first click", () => {
    press("touch", 5000);
    expect(isSecondPress({ detail: 1 })).toBe(false);
    press("touch", 5200);
    expect(isSecondPress({ detail: 1 })).toBe(true);
    expect(isSecondPress({ detail: 0 })).toBe(false);
    press("touch", 5400);
    expect(isSecondPress({ detail: 1 })).toBe(true);
    press("touch", 6000);
    expect(isSecondPress({ detail: 1 })).toBe(false);
    press("touch", 6200, 180);
    expect(isSecondPress({ detail: 1 })).toBe(false);
  });

  it("counts a tap after a swipe as a first one, since a swipe never becomes a click", () => {
    const swipe = Object.assign(new MouseEvent("pointerdown", { bubbles: true, clientX: 100, clientY: 100 }), { pointerType: "touch" });
    Object.defineProperty(swipe, "timeStamp", { value: 7000 });
    fireEvent(document.body, swipe);
    press("touch", 7300);
    expect(isSecondPress({ detail: 1 })).toBe(false);
    press("touch", 7500);
    expect(isSecondPress({ detail: 1 })).toBe(true);
    press("touch", 8200);
  });

  it("keeps a second press from submitting", () => {
    const preventDefault = jest.fn();
    ignoreSecondPress({ detail: 1, preventDefault });
    ignoreSecondPress({ detail: 0, preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
    ignoreSecondPress({ detail: 2, preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });
});

it("drops the second press once the control the first one hit has gone", () => {
  const [gone, next] = [0, 1].map(() => document.body.appendChild(document.createElement("button")));
  const onClick = jest.fn();
  gone.addEventListener("click", () => gone.remove());
  next.addEventListener("click", onClick);
  press("mouse", 9000);
  fireEvent.click(gone, { detail: 1 });
  // The mouse going down would take the focus from where the first press sent it.
  expect(fireEvent.mouseDown(next, { detail: 2 })).toBe(false);
  expect(fireEvent.click(next, { detail: 2 })).toBe(false);
  expect(onClick).not.toHaveBeenCalled();
  // The press before this one hit a control that is still here.
  fireEvent.click(next, { detail: 3 });
  expect(onClick).toHaveBeenCalledTimes(1);
});

it("drops the second press once the first one has pushed its control out from under it, and never a neighbor's own", () => {
  const [moved, next] = [0, 1].map(() => document.body.appendChild(document.createElement("button")));
  let top = 0;
  moved.getBoundingClientRect = () => ({ left: 0, right: 80, top, bottom: top + 44 }) as DOMRect;
  const onClick = jest.fn();
  next.addEventListener("click", onClick);
  fireEvent.click(moved, { detail: 1, clientX: 40, clientY: 40 });
  fireEvent.click(next, { detail: 2, clientX: 40, clientY: 48 });
  expect(onClick).toHaveBeenCalledTimes(1);
  fireEvent.click(moved, { detail: 1, clientX: 40, clientY: 40 });
  top = 70;
  expect(fireEvent.mouseDown(next, { detail: 2, clientX: 40, clientY: 40 })).toBe(false);
  expect(fireEvent.click(next, { detail: 2, clientX: 40, clientY: 40 })).toBe(false);
  expect(onClick).toHaveBeenCalledTimes(1);
});

it("doesn't take a press outside its control's box, as a wide tap area's or a label's can be, for one pushed aside", () => {
  const button = document.body.appendChild(document.createElement("button"));
  button.getBoundingClientRect = () => ({ left: 0, right: 80, top: 0, bottom: 44 }) as DOMRect;
  const onClick = jest.fn();
  button.addEventListener("click", onClick);
  fireEvent.click(button, { detail: 1, clientX: 40, clientY: 50 });
  fireEvent.click(button, { detail: 2, clientX: 40, clientY: 50 });
  expect(onClick).toHaveBeenCalledTimes(2);
});

it("lets the second press through when the first one only redrew what its control holds", () => {
  const button = document.body.appendChild(document.createElement("button"));
  const icon = button.appendChild(document.createElement("span"));
  const onClick = jest.fn(() => icon.remove());
  button.addEventListener("click", onClick);
  fireEvent.click(icon, { detail: 1 });
  fireEvent.click(button, { detail: 2 });
  expect(onClick).toHaveBeenCalledTimes(2);
});

it("keeps the Enter that accepts a word from an input method away from the page, and leaves it to the browser", () => {
  const field = document.body.appendChild(document.createElement("input"));
  const onKeyDown = jest.fn();
  field.addEventListener("keydown", onKeyDown);
  expect(fireEvent.keyDown(field, { key: "Enter", keyCode: 229, isComposing: true })).toBe(true);
  // Safari marks it by its old code alone.
  expect(fireEvent.keyDown(field, { key: "Enter", keyCode: 229 })).toBe(true);
  expect(onKeyDown).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: "Enter", keyCode: 13, isComposing: true });
  expect(onKeyDown).toHaveBeenCalledTimes(1);
});

it("counts a held Enter once, and lets it go on adding lines in the text area it began in", () => {
  const [button, lines] = ["button", "textarea"].map((tag) => document.body.appendChild(document.createElement(tag)));
  // A control can act on the key itself, so its repeats are kept from it as well as from the browser.
  const onKeyDown = jest.fn();
  button.addEventListener("keydown", onKeyDown);
  expect(fireEvent.keyDown(button, { key: "Enter" })).toBe(true);
  expect(fireEvent.keyDown(button, { key: "Enter", repeat: true })).toBe(false);
  expect(onKeyDown).toHaveBeenCalledTimes(1);
  expect(fireEvent.keyDown(button, { key: "Tab", repeat: true })).toBe(true);
  // The press sent focus to the text area, and the key is still the one held on the button.
  expect(fireEvent.keyDown(lines, { key: "Enter", repeat: true })).toBe(false);
  fireEvent.keyDown(lines, { key: "Enter" });
  expect(fireEvent.keyDown(lines, { key: "Enter", repeat: true })).toBe(true);
});
