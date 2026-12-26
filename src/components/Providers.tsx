"use client";

import { useEffect } from "react";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { ScrollDepthTracker } from "@/components/analytics/ScrollDepthTracker";
import { ActionClickTracker } from "@/components/analytics/ActionClickTracker";
import { FragmentLinkNavigation } from "@/components/navigation/FragmentLinkNavigation";
import { FragmentScrollOnLoad } from "@/components/navigation/FragmentScrollOnLoad";
// Loaded for its listener, which counts a held Enter once on every page.
import "@/lib/doublePress";
import { landBackAtOnce } from "@/lib/landBackAtOnce";
import { tabFromText } from "@/lib/tabFromText";
import { followTheme, themeScript } from "@/lib/theme";

/** Printed in the head, since a browser can draw the empty body before a script inside it runs. */
export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: themeScript }} />;
}

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(followTheme, []);
  useEffect(tabFromText, []);
  useEffect(landBackAtOnce, []);
  // Safari's engine can hold a finished download until the page next runs code. When that was React's
  // listener for a typed letter, the data came in with the box's old text and the letter was gone.
  // This one runs before the letter goes in, so the data lands first.
  useEffect(() => window.addEventListener("beforeinput", () => {}), []);

  return (
    <>
      {children}
      <FragmentLinkNavigation />
      <FragmentScrollOnLoad />
      {/* All three render nothing unless NEXT_PUBLIC_GA_MEASUREMENT_ID is set. */}
      <GoogleAnalytics />
      <ScrollDepthTracker />
      <ActionClickTracker />
    </>
  );
}
