import { act, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { Catalog97Dashboards } from "@/components/catalog97/Catalog97Dashboards";
import { getLiveToolGroups } from "@/constants/toolCategories";

jest.mock("@/components/ui/DeferredThemeToggle", () => ({ DeferredThemeToggle: () => null }));

const page = (
  <Catalog97Dashboards
    groups={getLiveToolGroups([
      { slug: "golf", title: "Golf", link: "/golf" },
      { slug: "wine-cellar", title: "Wine Cellar", link: "/wine-cellar" },
    ])}
    summaries={{}}
    cardLines={{}}
    latestPull={null}
    pullLog={[]}
    staleNote={null}
  />
);

it("searches for text typed in the server's box before React was ready", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  container.innerHTML = renderToString(page);
  container.querySelector<HTMLInputElement>('input[type="search"]')!.value = "golf";

  const root = await act(async () => hydrateRoot(container, page));
  expect(screen.getByRole("searchbox")).toHaveValue("golf");
  expect(screen.getByText("1 of 2 instruments shown")).toBeInTheDocument();
  act(() => root.unmount());
  container.remove();
});

it("keeps the underline's thickness and colour when a category is picked", () => {
  const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  render(page);
  const category = screen.getByRole("button", { name: /Lifestyle/ });
  fireEvent.click(category);
  expect(category).toHaveAttribute("aria-pressed", "true");
  // React logs an error when it rewrites a shorthand that resets the longhands beside it.
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});
