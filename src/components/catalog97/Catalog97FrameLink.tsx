"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";

/**
 * A link in the header, the footer, a project page's build note, or the fantasy
 * football bar. It fetches its page when someone points at it, focuses it, or
 * touches it, and not when it comes into view. The frame is on every page, and
 * fetching its header links ahead cost a visit 156 KB, which the draft
 * tracker's own data waited behind. With `prefetch={false}`, next/link drops
 * the fetch on hover too, so the first of those three puts the default back.
 */
export function Catalog97FrameLink(
  props: Omit<ComponentProps<typeof Link>, "prefetch" | "onMouseEnter" | "onFocus" | "onTouchStart">,
) {
  const [wanted, setWanted] = useState(false);
  const want = () => setWanted(true);

  return (
    <Link
      {...props}
      prefetch={wanted ? "auto" : false}
      onMouseEnter={want}
      onFocus={want}
      onTouchStart={want}
    />
  );
}
