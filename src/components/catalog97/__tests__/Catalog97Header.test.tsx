import { fireEvent, render, screen } from "@testing-library/react";
import { Catalog97Header } from "@/components/catalog97/Catalog97Header";

const mockUsePathname = jest.fn(() => "/");

jest.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
}));

jest.mock("@/components/ui/DeferredThemeToggle", () => ({
  DeferredThemeToggle: () => (
    <button type="button" aria-label="Theme: light. Switch to dark." />
  ),
}));

jest.mock("@/components/search/HeaderSearchPanel", () => ({
  HeaderSearchPanel: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog" aria-modal="true" aria-label="Site search">
      <button type="button" onClick={onClose}>
        Close search
      </button>
    </div>
  ),
}));

describe("Catalog97Header utilities", () => {
  beforeEach(() => {
    mockUsePathname.mockReturnValue("/");
    window.scrollTo = jest.fn();
  });

  it("keeps site search and theme controls available on Catalog routes", () => {
    render(<Catalog97Header />);

    fireEvent.click(
      screen.getByRole("button", { name: /search the site/i }),
    );

    expect(
      screen.getByRole("button", { name: /theme: light/i }),
    ).toBeVisible();
    expect(
      screen.getByRole("dialog", { name: "Site search" }),
    ).toBeVisible();
  });

  it("marks the header while search is open, so the stylesheet can lift it over the page", () => {
    render(<Catalog97Header />);
    const header = screen.getByRole("banner");

    expect(header).not.toHaveAttribute("data-search-open");

    fireEvent.click(screen.getByRole("button", { name: /search the site/i }));
    expect(header).toHaveAttribute("data-search-open");

    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(header).not.toHaveAttribute("data-search-open");
  });

  // A key pressed by itself can come from voice input or a brushed keyboard (WCAG 2.1.4).
  it.each(["/", "k"])("does nothing on %s pressed by itself", (key) => {
    render(<Catalog97Header />);

    const press = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    fireEvent(document.body, press);

    expect(press.defaultPrevented).toBe(false);
    expect(screen.queryByRole("dialog", { name: "Site search" })).not.toBeInTheDocument();
  });

  it("opens search from Cmd+K and Ctrl+K, inside an input too", () => {
    render(<Catalog97Header />);

    const input = document.createElement("input");
    document.body.appendChild(input);
    const commandK = new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true, cancelable: true });
    fireEvent(input, commandK);
    input.remove();

    expect(commandK.defaultPrevented).toBe(true);
    expect(screen.getByRole("dialog", { name: "Site search" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    fireEvent.keyDown(window, { key: "K", ctrlKey: true });
    expect(screen.getByRole("dialog", { name: "Site search" })).toBeVisible();
  });

  it("goes back down the page to where search was opened once it closes", () => {
    const scrolledTo = (value: number) => Object.defineProperty(window, "scrollY", { value, configurable: true });
    render(<Catalog97Header />);
    scrolledTo(3000);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    // The panel hangs at the top of the page, so the browser is up there when the shortcut is pressed again.
    scrolledTo(0);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 3000, behavior: "instant" });
  });

  it("stays put once the page is scrolled past the panel, or on from where search was opened", () => {
    const scrolledTo = (value: number) => Object.defineProperty(window, "scrollY", { value, configurable: true });
    render(<Catalog97Header />);
    scrolledTo(0);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    scrolledTo(1500);
    screen.getByRole("dialog").getBoundingClientRect = () => ({ bottom: -900 }) as DOMRect;
    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 1500, behavior: "instant" });
    scrolledTo(3000);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "instant" });
    scrolledTo(1500);
    screen.getByRole("dialog").getBoundingClientRect = () => ({ bottom: -900 }) as DOMRect;
    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 1500, behavior: "instant" });
    scrolledTo(0);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    scrolledTo(120);
    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 120, behavior: "instant" });
  });

  it("brings its button into view before it notes the place, since the page can still be gliding up to it", () => {
    const scrolledTo = (value: number) => Object.defineProperty(window, "scrollY", { value, configurable: true });
    render(<Catalog97Header />);
    scrolledTo(2600);
    const search = screen.getByRole("button", { name: /search the site/i });
    search.scrollIntoView = () => scrolledTo(0);
    fireEvent.click(search);
    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "instant" });
  });

  it("leaves Ctrl+K alone while a page's modal dialog is open", () => {
    render(<Catalog97Header />);

    const drawer = document.createElement("div");
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    document.body.appendChild(drawer);

    const controlK = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true });
    fireEvent(drawer, controlK);
    drawer.remove();

    expect(controlK.defaultPrevented).toBe(false);
    expect(screen.queryByRole("dialog", { name: "Site search" })).not.toBeInTheDocument();
  });
});
