"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { usePathname } from "next/navigation";
import { HeaderSearchPanel } from "@/components/search/HeaderSearchPanel";
import { DeferredThemeToggle } from "@/components/ui/DeferredThemeToggle";
import { catalog97NavLinks, isDashboardRoute } from "@/constants/catalog97Nav";
import { Catalog97Monet } from "./Catalog97Monet";
import { Catalog97EasterEggs } from "./Catalog97EasterEggs";
import { Catalog97FrameLink } from "./Catalog97FrameLink";
import { trackNavigationClick } from "@/lib/analytics";

/**
 * The Catalog 97 header, printed as a saffron sheet whose bottom edge tears
 * over the page. The wordmark is Anton poster type with the second ink off
 * register, and the current route is marked by an ink block behind its link.
 * Accepted in Impeccable live mode on 2026-09-23; styles are `.c97-header*`
 * in catalog97.css.
 */
export function Catalog97Header() {
  const pathname = usePathname();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  // The panel hangs at the top of the page, so opening it from further down leaves this place.
  const openedAt = useRef(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Close search after navigation
    setIsSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleKeydown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      // Search opened over a page's modal dialog would take focus out of it.
      // The search panel is a modal dialog too, inside this header, and the
      // shortcut stays claimed while it is the one that is open.
      const modal = document.querySelector('[aria-modal="true"]');
      if (modal && !modal.closest(".c97-header")) return;
      event.preventDefault();
      if (!modal) {
        openedAt.current = window.scrollY;
        // The panel hangs up there, and a glide would still be under way when a quick Esc puts it away.
        window.scrollTo({ top: 0, behavior: "instant" });
      }
      setIsSearchOpen(true);
    };

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, []);

  return (
    <header
      data-c97-surface="ink-saffron"
      className="c97-header"
      // The stylesheet lifts the header over the page while its search hangs below it.
      data-search-open={isSearchOpen || undefined}
    >
      <div className="c97-shell c97-header-row">
        <Catalog97FrameLink href="/" className="c97-brand c97-header-brand">
          Isaac Vazquez
        </Catalog97FrameLink>
        <Catalog97Monet />
        <Catalog97EasterEggs />
        <nav aria-label="Main" className="c97-header-nav">
          {catalog97NavLinks.map((link) => {
            const exact = pathname === link.href;
            const inSection =
              (link.href !== "/" && pathname.startsWith(`${link.href}/`)) ||
              (link.href === "/dashboards" && isDashboardRoute(pathname));
            const current = exact ? "page" : inSection ? "true" : undefined;
            return (
              <Catalog97FrameLink
                key={link.href}
                href={link.href}
                aria-current={current}
                // The page for a wrong address is built without its address, and hydration keeps an attribute as served.
                ref={(anchor) => {
                  if (current) anchor?.setAttribute("aria-current", current);
                }}
                className="c97-microlink c97-header-link"
                onClick={() =>
                  trackNavigationClick({
                    link_text: link.label,
                    link_url: link.href,
                    nav_location: "header_primary",
                  })
                }
              >
                {link.label}
              </Catalog97FrameLink>
            );
          })}
        </nav>
        <div className="c97-header-tools">
          <button
            type="button"
            aria-label="Search the site (press Ctrl+K or Cmd+K)"
            aria-haspopup="dialog"
            aria-expanded={isSearchOpen}
            className="c97-microlink c97-header-util"
            onClick={(event) => {
              // Someone who tabbed up here can press it while the page is still gliding to the top.
              event.currentTarget.scrollIntoView?.({ block: "nearest", behavior: "instant" });
              openedAt.current = window.scrollY;
              setIsSearchOpen((current) => !current);
            }}
          >
            Search
          </button>
          <DeferredThemeToggle />
        </div>
      </div>
      {isSearchOpen ? (
        <HeaderSearchPanel
          onClose={() => {
            const panel = document.querySelector('.c97-header [aria-modal="true"]');
            // Someone who has scrolled past the panel, or on from where they opened it, stays where they are.
            const top = panel && panel.getBoundingClientRect().bottom < 0 ? window.scrollY : Math.max(window.scrollY, openedAt.current);
            // The panel hands focus back as it goes, which can move the page, so it goes first.
            flushSync(() => setIsSearchOpen(false));
            window.scrollTo({ top, behavior: "instant" });
          }}
        />
      ) : null}
    </header>
  );
}
