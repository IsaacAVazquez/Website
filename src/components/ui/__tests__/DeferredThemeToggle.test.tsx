import { Suspense } from "react";
import { act, render } from "@testing-library/react";

import { DeferredThemeToggle } from "../DeferredThemeToggle";

// The app router's own version. The one Jest finds is the pages router's, which never throws.
jest.mock("next/dynamic", () => jest.requireActual("next/dist/shared/lib/app-dynamic"));
jest.mock("@/components/ui/ThemeToggle", () => {
  throw new Error("Loading chunk failed.");
});

describe("DeferredThemeToggle", () => {
  // The toggle is client-only, so React renders it after hydration and shows
  // its placeholder until then. With no boundary of its own around that, the
  // page content on every dashboard hydrated about 225 ms later, 310 to 346 ms
  // against 84 to 118 ms, measured in Chromium on a local production build
  // with the header hydrating at the same time either way.
  it("puts the client-only toggle inside a Suspense boundary of its own", () => {
    const element = DeferredThemeToggle({ className: "toggle" });

    expect(element.type).toBe(Suspense);
    expect(element.props.fallback).toBeTruthy();
    expect(element.props.children.props.className).toBe("toggle");
  });

  it("leaves its space empty when the toggle's file is lost, and never reaches the error page", async () => {
    const { container } = await act(async () => render(<DeferredThemeToggle />));
    expect(container.querySelector('span[aria-hidden="true"]')).toBeInTheDocument();
  });
});
