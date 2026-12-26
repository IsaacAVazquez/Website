import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

jest.mock("next/font/google", () => ({
  Fragment_Mono: () => ({ variable: "font-fragment-mono" }),
  // Catalog 97 stack.
  Newsreader: () => ({ variable: "font-c97-newsreader" }),
  Archivo: () => ({ variable: "font-c97-archivo" }),
  Anton: () => ({ variable: "font-c97-anton" }),
  Great_Vibes: () => ({ variable: "font-c97-great-vibes" }),
}));

jest.mock("@/components/Providers", () => ({
  Providers: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ThemeScript: () => <script data-theme-script="" />,
}));

jest.mock("@/components/ConditionalLayout", () => ({
  ConditionalLayout: ({ children }: { children: React.ReactNode }) => (
    <main id="main-content">{children}</main>
  ),
}));

import RootLayout from "@/app/layout";

describe("RootLayout", () => {
  it("does not render third-party analytics scripts in the app shell", () => {
    const html = renderToStaticMarkup(
      <RootLayout>
        <div>Page content</div>
      </RootLayout>
    );

    expect(html).toContain("Page content");
    expect(html).not.toContain("googletagmanager");
    expect(html).not.toContain("google-analytics");
    expect(html).not.toContain("gtag/js");
    expect(html).not.toContain("contentsquare");
    expect(html).not.toContain("t.contentsquare.net");
  });

  // A browser can paint what it has read of a page, so the theme has to be on before the body arrives.
  it("sets the theme from the head", () => {
    const html = renderToStaticMarkup(
      <RootLayout>
        <div>Page content</div>
      </RootLayout>
    );

    expect(html.indexOf("data-theme-script")).toBeGreaterThan(-1);
    expect(html.indexOf("data-theme-script")).toBeLessThan(html.indexOf("</head>"));
  });

  // Impeccable's live mode injects a localhost:8400 script between
  // impeccable-live-start/end comments and only removes it through its own stop
  // path. One was committed and shipped a CSP console error on every page.
  it("ships no script from a local dev server", () => {
    const html = renderToStaticMarkup(
      <RootLayout>
        <div>Page content</div>
      </RootLayout>
    );

    expect(html).not.toMatch(/<script[^>]+src="https?:\/\/(localhost|127\.0\.0\.1)/);
  });
});
