import { fireEvent, render, screen } from "@testing-library/react";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import { ThemeToggle } from "../ThemeToggle";

describe("ThemeToggle", () => {
  beforeEach(() => {
    localStorage.clear();
    resetBrowserStorageMemory();
  });

  it("renders with the default touch target classes", () => {
    render(<ThemeToggle />);

    const button = screen.getByRole("button", {
      name: "Theme: light. Switch to dark.",
    });

    expect(button).toHaveClass("min-h-[44px]");
    expect(button).toHaveClass("min-w-[44px]");
    expect(button).toHaveClass("justify-center");
  });

  it("switches to the other theme, saves it, and merges custom classes", () => {
    localStorage.setItem("theme", "dark");
    render(<ThemeToggle className="px-3 custom-theme-class" />);

    const button = screen.getByRole("button", {
      name: "Theme: dark. Switch to light.",
    });

    expect(button).toHaveClass("custom-theme-class");
    expect(button).toHaveClass("px-3");

    fireEvent.click(button);

    expect(localStorage.getItem("theme")).toBe("light");
    expect(button).toHaveAccessibleName("Theme: light. Switch to dark.");
  });
});
