import { landBackAtOnce } from "../landBackAtOnce";

const behavior = () => document.documentElement.style.scrollBehavior;
const pop = (state: unknown) => window.dispatchEvent(new PopStateEvent("popstate", { state }));

it("turns the glide off for a trip through history, and not for a link within the page", () => {
  jest.useFakeTimers();
  const stop = landBackAtOnce();

  pop(null);
  expect(behavior()).toBe("");

  pop({ __NA: true });
  expect(behavior()).toBe("auto");
  jest.advanceTimersByTime(99);
  // A second press starts the wait again.
  pop({ __NA: true });
  jest.advanceTimersByTime(99);
  expect(behavior()).toBe("auto");
  jest.advanceTimersByTime(1);
  expect(behavior()).toBe("");

  stop();
  pop({ __NA: true });
  expect(behavior()).toBe("");
});
