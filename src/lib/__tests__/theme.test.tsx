import { act, render, screen } from "@testing-library/react";
import { resetBrowserStorageMemory } from "../browserStorage";
import { followTheme, setTheme, themeScript, useTheme } from "../theme";

const root = document.documentElement;
const systemListeners = new Set<() => void>();
let systemDark = false;
let stop = () => {};

function setSystem(dark: boolean) {
  systemDark = dark;
  act(() => systemListeners.forEach((listener) => listener()));
}

/** What a visitor sees of the theme, with the browser bar's colour from the first tag, the one that wins. */
function look() {
  return {
    theme: root.className,
    scheme: root.style.colorScheme,
    bar: document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content,
  };
}

function clearPage() {
  root.className = "";
  root.removeAttribute("style");
  // The pair Next prints from `viewport`.
  document.head.innerHTML =
    '<meta name="theme-color" content="#f1ebdf" media="(prefers-color-scheme: light)">' +
    '<meta name="theme-color" content="#14100c" media="(prefers-color-scheme: dark)">';
}

const LIGHT = { theme: "light", scheme: "light", bar: "#F1EBDF" };
const DARK = { theme: "dark", scheme: "dark", bar: "#14100C" };

describe("theme", () => {
  beforeEach(() => {
    localStorage.clear();
    resetBrowserStorageMemory();
    clearPage();
    systemDark = false;
    window.matchMedia = jest.fn((media: string) => ({
      media,
      get matches() { return systemDark; },
      addEventListener: (_type: string, listener: () => void) => systemListeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => systemListeners.delete(listener),
    })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    stop();
    stop = () => {};
    systemListeners.clear();
  });

  it.each([
    [null, "light", LIGHT],
    [null, "dark", DARK],
    ["light", "dark", LIGHT],
    ["dark", "light", DARK],
    ["system", "dark", DARK],
    ["sepia", "light", LIGHT],
  ])("paints a saved %s on a %s system the same before React starts and after", (saved, system, expected) => {
    if (saved) localStorage.setItem("theme", saved);
    systemDark = system === "dark";

    new Function(themeScript)();
    expect(look()).toEqual(expected);
    stop = followTheme();
    expect(look()).toEqual(expected);
    // The one tag the script made, ahead of Next's two.
    expect(document.head.querySelectorAll("meta")).toHaveLength(3);

    stop();
    clearPage();
    stop = followTheme();
    expect(look()).toEqual(expected);
  });

  it("follows the system until a theme is saved, and another tab's choice after that", () => {
    stop = followTheme();
    setSystem(true);
    expect(look()).toEqual(DARK);

    setTheme("light");
    expect(look()).toEqual(LIGHT);
    setSystem(false);
    setSystem(true);
    expect(look()).toEqual(LIGHT);

    window.dispatchEvent(new StorageEvent("storage", { key: "theme", newValue: "dark" }));
    expect(look()).toEqual(DARK);
  });

  it("gives components the theme on the page", () => {
    function Name() {
      return <p>{useTheme()}</p>;
    }
    render(<Name />);
    expect(screen.getByText("light")).toBeInTheDocument();
    setSystem(true);
    expect(screen.getByText("dark")).toBeInTheDocument();
    act(() => setTheme("light"));
    expect(screen.getByText("light")).toBeInTheDocument();
  });
});
