"use client";

// The components assume the Next.js app around them: the .dark class on <html>,
// an app router for <Link> and usePathname, and the image pipeline. None of
// that exists in a preview card or in a design on claude.ai, so this wrapper
// supplies stand-ins and the token scope.
//
// Both divs are needed. The surface rules in catalog97.css are written as
// `.c97-page [data-c97-surface]`, a descendant selector, which is also how the
// site nests them.
import * as React from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { ImageConfigContext } from "next/dist/shared/lib/image-config-context.shared-runtime";
import { imageConfigDefault } from "next/dist/shared/lib/image-config";
import { followTheme, setTheme } from "../src/lib/theme";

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

// The page around a preview sets the theme as a class on <html>. followTheme
// paints the saved theme or the system's over it, so save the one that is
// already there first, which also replaces any theme an earlier preview saved.
function keepPageTheme() {
  setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  return followTheme();
}

export interface Catalog97ProviderProps {
  children?: React.ReactNode;
  /** The route the header marks as current. */
  pathname?: string;
  /** Pads a part shown on its own. A band, a shell, a header, or a drawer keeps its own edge. */
  inset?: boolean;
}

export function Catalog97Provider({ children, pathname = "/", inset }: Catalog97ProviderProps) {
  React.useEffect(keepPageTheme, []);
  return (
    <AppRouterContext.Provider value={router}>
      <PathnameContext.Provider value={pathname}>
        <ImageConfigContext.Provider value={imageConfig}>
          <div className="c97-page" data-c97 data-c97-surface="paper">
            <div data-c97-surface="paper" data-inset={inset || undefined}>
              {children}
            </div>
          </div>
        </ImageConfigContext.Provider>
      </PathnameContext.Provider>
    </AppRouterContext.Provider>
  );
}
