import { lazy, Suspense, type ReactNode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { Providers } from "../Providers";

// React hands a page that is still loading back to its loading screen when a
// context above it changes. next-themes changed one on every load where the
// saved theme wasn't the system's.
it("keeps a page that is still loading on the screen when the saved theme isn't the system's", async () => {
  localStorage.setItem("theme", "dark"); // jest.setup.js answers every media query with no.
  const site = (page: ReactNode) => (
    <Providers>
      <Suspense fallback={<p>Loading</p>}>{page}</Suspense>
    </Providers>
  );
  const container = document.createElement("div");
  container.innerHTML = renderToString(site(<p>The rankings</p>));
  document.body.append(container);

  const StillLoading = lazy(() => new Promise<never>(() => {}));
  let root!: Root;
  await act(async () => {
    root = hydrateRoot(container, site(<StillLoading />));
  });

  expect(document.documentElement).toHaveClass("dark");
  expect(container).toHaveTextContent("The rankings");
  expect(container).not.toHaveTextContent("Loading");

  await act(async () => root.unmount());
  container.remove();
});

it("counts a held Enter once, on any page", () => {
  render(
    <Providers>
      <button type="button">Show more</button>
    </Providers>,
  );
  expect(fireEvent.keyDown(screen.getByRole("button"), { key: "Enter", repeat: true })).toBe(false);
});
