"use client";

import { useEffect } from "react";

/** The page's lazy pictures, asked for now whether or not they are near the screen. */
function fetchLazyPictures() {
  document
    .querySelectorAll<HTMLImageElement>('main img[loading="lazy"]')
    .forEach((picture) => {
      picture.loading = "eager";
    });
}

/**
 * Arms every `[data-reveal]` element on the page and releases each one as it
 * scrolls into view, which is what the plate scale-in in `catalog97.css`
 * keys on. Nothing is armed under reduced motion or without JavaScript, so
 * the page is fully legible before and without it.
 *
 * It also fetches the pictures further down once the page has loaded, because
 * a print from a page nobody has scrolled leaves out any that are still waiting.
 */
export function Catalog97Reveal() {
  useEffect(() => {
    if (document.readyState === "complete") {
      fetchLazyPictures();
      return;
    }
    window.addEventListener("load", fetchLazyPictures);
    return () => window.removeEventListener("load", fetchLazyPictures);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-reveal", "shown");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -6% 0px" },
    );
    document.querySelectorAll("[data-reveal]").forEach((element) => {
      element.setAttribute("data-reveal", "armed");
      observer.observe(element);
    });
    return () => observer.disconnect();
  }, []);

  return null;
}
