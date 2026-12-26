import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import ArcadeClient from "../ArcadeClient";
import { KONAMI_SEQUENCE } from "@/components/catalog97/konami";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";

const HISCORE_KEY = "arcade-reactor-hiscore-v1";

function pressKonami() {
  act(() => {
    KONAMI_SEQUENCE.forEach((key) => fireEvent.keyDown(window, { key }));
  });
}

/** Renders the cabinet and lets the boot text type itself out. */
function boot() {
  render(<ArcadeClient />);
  act(() => jest.advanceTimersByTime(5000));
}

function start() {
  fireEvent.click(screen.getByRole("button", { name: /START GAME|RETRY/ }));
}

/** The first round lights 400ms after the start, and this hits its target. */
function scoreOnce() {
  act(() => jest.advanceTimersByTime(400));
  fireEvent.pointerDown(screen.getByRole("button", { name: /target live/ }));
}

/** Lets every round time out until the lives are gone. */
function runOutTheClock() {
  act(() => jest.advanceTimersByTime(90_000));
}

const lives = () => screen.getByText("LIVES").nextElementSibling;
const gameOver = () => screen.getByText("GAME OVER").nextElementSibling;

describe("ArcadeClient", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    window.localStorage.clear();
    resetBrowserStorageMemory();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    cleanup();
  });

  it("plays a normal run on three lives and saves its score", () => {
    boot();
    start();
    expect(lives()).toHaveTextContent("♥♥♥");

    scoreOnce();
    runOutTheClock();

    expect(gameOver()).toHaveTextContent("You scored 10. New high score, and the cabinet remembers.");
    expect(window.localStorage.getItem(HISCORE_KEY)).toBe("10");
  });

  it("doesn't say the cabinet remembers a score the browser refused, or that a tie is a new high", () => {
    window.localStorage.setItem(HISCORE_KEY, "10");
    boot();
    start();
    scoreOnce();
    runOutTheClock();
    expect(gameOver()).toHaveTextContent("You scored 10. High score to beat: 10.");
    cleanup();

    window.localStorage.setItem(HISCORE_KEY, "5");
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    boot();
    start();
    scoreOnce();
    runOutTheClock();
    expect(gameOver()).toHaveTextContent("You scored 10. New high score, but this browser isn't saving it.");
  });

  it("gives 30 lives when the code lands before the run starts", () => {
    boot();
    pressKonami();
    expect(screen.getByRole("status")).toHaveTextContent("> cheat accepted. 30 lives.");

    start();
    expect(lives()).toHaveTextContent("♥ x30");
  });

  it("gives 30 lives when the code lands in the middle of a run", () => {
    boot();
    start();
    act(() => jest.advanceTimersByTime(400));

    pressKonami();
    expect(lives()).toHaveTextContent("♥ x30");
    expect(screen.getByRole("status")).toHaveTextContent("> cheat accepted. 30 lives.");
  });

  it("keeps a 30 life run off the saved high score", () => {
    window.localStorage.setItem(HISCORE_KEY, "5");
    boot();
    pressKonami();
    start();

    scoreOnce();
    runOutTheClock();

    expect(gameOver()).toHaveTextContent(
      "You scored 10 with 30 lives, so the cabinet isn't counting it. High score to beat: 5.",
    );
    expect(window.localStorage.getItem(HISCORE_KEY)).toBe("5");
  });

  it("goes back to three lives on the run after", () => {
    boot();
    pressKonami();
    start();
    runOutTheClock();

    start();
    expect(lives()).toHaveTextContent("♥♥♥");
    expect(screen.getByRole("status")).not.toHaveTextContent("cheat accepted");
  });

  it("leaves the code alone while someone is typing in a field", () => {
    boot();
    const input = document.body.appendChild(document.createElement("input"));
    act(() => {
      KONAMI_SEQUENCE.forEach((key) => fireEvent.keyDown(input, { key }));
    });
    input.remove();

    start();
    expect(lives()).toHaveTextContent("♥♥♥");
  });

  it("takes the number keys on the grid and nowhere else while a run is live", () => {
    // Pins the round to a target in cell 5 with no decoy. A random decoy in a
    // lower cell would take the 1-to-9 sweep below as a miss first.
    jest.spyOn(Math, "random").mockReturnValue(0.5);
    boot();
    start();
    act(() => jest.advanceTimersByTime(400));
    const score = () => screen.getByText("SCORE").nextElementSibling;
    const digits = "123456789".split("");

    // One of the nine cells is the live target, so one of these would score.
    // fireEvent returns false when a handler called preventDefault.
    const sent = [document.body, screen.getByRole("link", { name: "portfolio" })].flatMap((element) =>
      digits.map((key) => fireEvent.keyDown(element, { key })),
    );
    expect(sent).toEqual(Array(18).fill(true));
    expect(score()).toHaveTextContent("00000");

    const grid = screen.getByRole("group", { name: "Reactor grid" });
    expect(grid).toHaveFocus();
    // A digit held with Ctrl, Cmd, or Alt is the browser's shortcut.
    for (const modifier of ["ctrlKey", "metaKey", "altKey"]) {
      digits.forEach((key) => expect(fireEvent.keyDown(grid, { key, [modifier]: true })).toBe(true));
    }
    expect(score()).toHaveTextContent("00000");
    digits.forEach((key) => fireEvent.keyDown(grid, { key }));
    expect(score()).toHaveTextContent("00010");

    // Space would scroll the grid away, and Tab has to get out of it.
    expect(fireEvent.keyDown(grid, { key: " " })).toBe(false);
    expect(fireEvent.keyDown(grid, { key: "Tab" })).toBe(true);
  });

  it("moves focus to the grid when start or retry unmounts with the overlay", () => {
    boot();
    start();
    expect(screen.getByRole("group", { name: "Reactor grid" })).toHaveFocus();

    runOutTheClock();
    expect(screen.getByRole("button", { name: /RETRY/ })).toHaveFocus();
    start();
    expect(screen.getByRole("group", { name: "Reactor grid" })).toHaveFocus();
  });
});
