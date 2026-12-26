/*
 * The second press of a double click or a double tap, which lands on whatever took the place of
 * the button it was meant for. A mouse counts its clicks. Safari and Firefox call every tap a
 * first click, so a tap is judged by the time and the place of the one before it.
 */

const QUICK_MS = 500;
const NEAR_PX = 30;
/** What a press is on, since a press can redraw the icon or the words inside a control that stays. */
const CONTROL = "a, button, summary, label, [role]";

let last = { x: 0, y: 0, at: -Infinity };
let taps = 0;
let pressed: Element | null = null;
/** Where that press landed, or null when that was outside the control, as a wide tap area's or a label's can be. */
let spot: { x: number; y: number } | null = null;
let enterBegan: EventTarget | null = null;
/** Whether the last press became a click. A swipe never does, so a tap after one is a first press. */
let clicked = false;

if (typeof document !== "undefined") {
  // A held Enter repeats, and each repeat would press the button again, or whatever took the focus
  // from it, such as the next row's Unfollow. So it counts once, except in the text area it began in.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter") return;
      // This Enter accepts a word from a Japanese, Chinese, or Korean input method, so it isn't the page's.
      // It carries the old code 229. A phone's keyboard can send an ordinary Enter while it still holds a
      // word open, and that one is the page's.
      if (event.keyCode === 229) {
        event.stopPropagation();
        return;
      }
      if (!event.repeat) {
        enterBegan = event.target;
        return;
      }
      if (event.target === enterBegan && event.target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    ({ pointerType, timeStamp, clientX, clientY }) => {
      const isQuick =
        clicked &&
        pointerType !== "mouse" &&
        timeStamp - last.at < QUICK_MS &&
        Math.hypot(clientX - last.x, clientY - last.y) < NEAR_PX;
      taps = isQuick ? taps + 1 : 1;
      clicked = false;
      last = { x: clientX, y: clientY, at: timeStamp };
    },
    true,
  );
  const isOver = (control: Element, { x, y }: { x: number; y: number }) => {
    const { left, right, top, bottom } = control.getBoundingClientRect();
    return x >= left && x <= right && y >= top && y <= bottom;
  };
  // A press can take its own control away, such as a drawer's Close or a removed row's button, or push it
  // aside with a line above it, and the second half of a double click isn't meant for what is there now.
  // The mouse going down would also take the focus from where that first press sent it.
  const dropStray = (event: MouseEvent) => {
    const isStray =
      isSecondPress(event) && pressed !== null && (!pressed.isConnected || (spot !== null && !isOver(pressed, spot)));
    if (event.type === "click" && event.target instanceof Element) {
      pressed = event.target.closest(CONTROL) ?? event.target;
      const at = { x: event.clientX, y: event.clientY };
      spot = isOver(pressed, at) ? at : null;
      clicked = true;
    }
    if (!isStray) return;
    event.preventDefault();
    event.stopPropagation();
  };
  document.addEventListener("mousedown", dropStray, true);
  document.addEventListener("click", dropStray, true);
}

/** Whether a click is the second press of a quick run, or a later one. One from a key never is. */
export function isSecondPress({ detail }: { detail: number }): boolean {
  return (detail === 1 ? taps : detail) > 1;
}

/** For the `onClick` of a submit button, so a second press doesn't submit what the first one left. */
export function ignoreSecondPress(event: { detail: number; preventDefault: () => void }): void {
  if (isSecondPress(event)) event.preventDefault();
}
