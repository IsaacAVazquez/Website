"use client";

// The components assume the Next.js app around them: next-themes for the .dark
// class, an app router for <Link> and usePathname, and the image pipeline. None
// of that exists in a preview card or in a design on claude.ai, so this wrapper
// supplies stand-ins and the token scope.
//
// Both divs are needed. The surface rules in catalog97.css are written as
// `.c97-page [data-c97-surface]`, a descendant selector, which is also how the
// site nests them.
import * as React from "react";
import { ThemeProvider } from "next-themes";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { ImageConfigContext } from "next/dist/shared/lib/image-config-context.shared-runtime";
import { imageConfigDefault } from "next/dist/shared/lib/image-config";

const noop = () => {};
const router = {
  back: noop,
  forward: noop,
  refresh: noop,
  hmrRefresh: noop,
  push: noop,
  replace: noop,
  prefetch: noop,
} as unknown as React.ContextType<typeof AppRouterContext>;

const imageConfig = {
  ...imageConfigDefault,
  unoptimized: true,
} as React.ContextType<typeof ImageConfigContext>;

const THEME_KEY = "catalog97-theme";

// The page around a preview sets the theme as a class on <html>. next-themes
// would replace it with its own default, so start from what is already there and
// drop any theme an earlier preview saved.
function startingTheme(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  try {
    window.localStorage.removeItem(THEME_KEY);
  } catch {
    // Storage is blocked in a sandboxed frame, and there is nothing to drop.
  }
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export interface Catalog97ProviderProps {
  children?: React.ReactNode;
  /** The route the header marks as current. */
  pathname?: string;
  /** Pads a part shown on its own. A band, a shell, a header, or a drawer keeps its own edge. */
  inset?: boolean;
}

export function Catalog97Provider({ children, pathname = "/", inset }: Catalog97ProviderProps) {
  const [theme] = React.useState(startingTheme);
  return (
    <AppRouterContext.Provider value={router}>
      <PathnameContext.Provider value={pathname}>
        <ImageConfigContext.Provider value={imageConfig}>
          <ThemeProvider
            attribute="class"
            defaultTheme={theme}
            enableSystem={false}
            storageKey={THEME_KEY}
          >
            <div className="c97-page" data-c97 data-c97-surface="paper">
              <div data-c97-surface="paper" data-inset={inset || undefined}>
                {children}
              </div>
            </div>
          </ThemeProvider>
        </ImageConfigContext.Provider>
      </PathnameContext.Provider>
    </AppRouterContext.Provider>
  );
}
