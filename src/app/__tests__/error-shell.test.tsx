import { fireEvent, render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import GlobalRouteError from "@/app/error";

jest.mock("next/navigation", () => ({
  usePathname: jest.fn(),
}));

jest.mock("@/lib/logger", () => ({
  logger: { error: jest.fn() },
}));

jest.mock("@/components/ui/DeferredThemeToggle", () => ({
  DeferredThemeToggle: () => (
    <button type="button" aria-label="Theme: light. Switch to dark." />
  ),
}));

const mockUsePathname = usePathname as jest.MockedFunction<typeof usePathname>;

describe("Catalog 97 error shells", () => {
  const error = new Error("render failed");
  const reset = jest.fn();

  beforeEach(() => {
    reset.mockClear();
  });

  it("keeps the Catalog shell when a Catalog route reaches the global boundary", () => {
    mockUsePathname.mockReturnValue("/about");

    const { container } = render(
      <GlobalRouteError error={error} reset={reset} />,
    );

    expect(container.querySelectorAll("header")).toHaveLength(1);
    expect(container.querySelectorAll("main#main-content")).toHaveLength(1);
    expect(container.querySelectorAll("footer")).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Couldn't load this page." }),
    ).toBeVisible();
  });

  it("keeps the Catalog shell when /dashboards reaches the global boundary", () => {
    mockUsePathname.mockReturnValue("/dashboards");

    const { container } = render(
      <GlobalRouteError error={error} reset={reset} />,
    );

    expect(container.querySelectorAll("header")).toHaveLength(1);
    expect(container.querySelectorAll("main#main-content")).toHaveLength(1);
    expect(container.querySelectorAll("footer")).toHaveLength(1);
  });

  it("leaves Working Instrument errors for the global layout to wrap", () => {
    mockUsePathname.mockReturnValue("/investments");

    const { container } = render(
      <GlobalRouteError error={error} reset={reset} />,
    );

    expect(container.querySelector(".c97-page")).toBeNull();
    expect(container.querySelector("main")).toBeNull();
    expect(
      screen.getByRole("heading", { level: 1, name: "Couldn't load this page." }),
    ).toBeVisible();
  });

  it("draws the page again on Try again, and reloads when a script file is missing", () => {
    mockUsePathname.mockReturnValue("/investments");
    // jsdom has no navigation, so a reload shows up as its "not implemented" error.
    const notImplemented = jest.spyOn(console, "error").mockImplementation(() => {});

    const { rerender } = render(<GlobalRouteError error={error} reset={reset} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);

    const missing = Object.assign(new Error("Loading chunk 12 failed."), { name: "ChunkLoadError" });
    rerender(<GlobalRouteError error={missing} reset={reset} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(String(notImplemented.mock.calls.at(-1)?.[0])).toMatch(/navigation/i);
    notImplemented.mockRestore();
  });
});
