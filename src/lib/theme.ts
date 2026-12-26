import { useSyncExternalStore } from "react";
import {
  getBrowserStorageSnapshot,
  subscribeBrowserStorage,
  writeBrowserStorageString,
} from "@/lib/browserStorage";

/*
 * The site's light and dark theme. A saved choice wins, and with none saved the
 * site follows the system.
 *
 * It stays out of React context on purpose. next-themes held it in a context
 * around the whole page and changed that context as soon as the page loaded.
 * When the saved theme wasn't the system's, a slow page that React was still
 * hydrating went back to its loading screen.
 */

type Theme = "light" | "dark";

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

// The colours `body` prints in catalog97.css, for the browser's bar. The capitals
// matter. Next prints a pair of theme-color tags of its own from `viewport`, and
// React would take a tag spelled the same way for one of them and remove it with
// the pair on the next page.
const BAR_COLOR = { light: "#F1EBDF", dark: "#14100C" } as const;

function readTheme(): Theme {
  const saved = getBrowserStorageSnapshot(STORAGE_KEY, "");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function subscribe(onChange: () => void): () => void {
  const system = window.matchMedia(DARK_QUERY);
  const unsubscribe = subscribeBrowserStorage(STORAGE_KEY, onChange);
  system.addEventListener("change", onChange);
  return () => {
    unsubscribe();
    system.removeEventListener("change", onChange);
  };
}

function paintTheme(): void {
  const theme = readTheme();
  const root = document.documentElement;
  root.classList.toggle("light", theme === "light");
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;

  // The first tag that applies wins, so this one goes ahead of Next's pair.
  let bar = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (!bar) {
    bar = document.createElement("meta");
    bar.name = "theme-color";
    document.head.prepend(bar);
  }
  bar.content = BAR_COLOR[theme];
}

/** Keeps `<html>` and the browser's bar on the theme until the returned function is called. */
export function followTheme(): () => void {
  paintTheme();
  return subscribe(paintTheme);
}

/** The theme on the page now. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => "light");
}

export function setTheme(theme: Theme): void {
  writeBrowserStorageString(STORAGE_KEY, theme);
}

/**
 * What `paintTheme` does, as an inline script that runs before the first paint,
 * so the page never flashes the other theme. theme.test.tsx holds the two together.
 */
export const themeScript = `(function () {
  var saved = null;
  try { saved = localStorage.getItem("${STORAGE_KEY}"); } catch (error) {}
  var theme = saved === "light" || saved === "dark" ? saved : matchMedia("${DARK_QUERY}").matches ? "dark" : "light";
  var root = document.documentElement;
  root.classList.add(theme);
  root.style.colorScheme = theme;
  var bar = document.createElement("meta");
  bar.name = "theme-color";
  bar.content = theme === "dark" ? "${BAR_COLOR.dark}" : "${BAR_COLOR.light}";
  document.head.prepend(bar);
})()`;
