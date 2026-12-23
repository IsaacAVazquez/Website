import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NewsletterConfirmPage, { metadata } from "@/app/newsletter/confirm/page";
import { trackNewsletterSubscribe } from "@/lib/analytics";
import { NewsletterConfirm } from "../NewsletterConfirm";

jest.mock("@/lib/analytics", () => ({
  trackNewsletterSubscribe: jest.fn(),
}));

const originalFetch = global.fetch;
const mockFetch = jest.fn();

function answer(status: number, body: object) {
  mockFetch.mockResolvedValue({ ok: status === 200, status, json: async () => body });
}

describe("NewsletterConfirm", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = mockFetch as unknown as typeof fetch;
    window.__newsletterToken = "tok";
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete window.__newsletterToken;
    window.history.replaceState(null, "", "/");
  });

  it("sends nothing until the button is pressed, then confirms and counts the subscriber", async () => {
    answer(200, { success: true, message: "You are on the list.", source: "agent_build_index" });
    render(<NewsletterConfirm />);
    expect(mockFetch).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Confirm my signup" }));

    expect(await screen.findByRole("status")).toHaveTextContent("You are on the list.");
    expect(screen.getByRole("status")).toHaveFocus();
    expect(mockFetch).toHaveBeenCalledWith(
      "/api/newsletter/confirm",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ token: "tok" }) })
    );
    expect(trackNewsletterSubscribe).toHaveBeenCalledWith({ signup_location: "agent_build_index" });
  });

  it("keeps focus on the button while the request runs, and sends it once", async () => {
    let finish = (_: unknown) => {};
    mockFetch.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<NewsletterConfirm />);
    await userEvent.click(screen.getByRole("button"));
    const button = screen.getByRole("button", { name: "Confirming…" });
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-disabled", "true");
    // jsdom leaves focus on a disabled button, and browsers do not.
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    finish({ ok: false, status: 502, json: async () => ({ message: "Please try again." }) });
    await screen.findByRole("alert");
    expect(screen.getByRole("button")).toHaveFocus();
  });

  it("loads again when a link is pasted into the same tab, and not for other fragments", () => {
    // jsdom cannot navigate, and says so through console.error.
    const navigations = jest.spyOn(console, "error").mockImplementation(() => {});
    render(<NewsletterConfirm />);
    window.history.replaceState(null, "", "#main-content");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(navigations).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "#token=another");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(String(navigations.mock.calls[0]?.[0])).toContain("navigation");
    navigations.mockRestore();
  });

  it("tells a reload after confirming that nothing is left to do, without an alert", () => {
    delete window.__newsletterToken;
    render(<NewsletterConfirm />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("you are done");
    expect(screen.getByRole("status")).not.toHaveFocus();
    expect(screen.getByRole("link", { name: "sign up again" })).toHaveAttribute("href", "/agent-build-index");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("offers a new signup when the token is expired or altered", async () => {
    answer(400, { success: false, message: "That link has expired." });
    render(<NewsletterConfirm />);
    await userEvent.click(screen.getByRole("button"));
    expect(await screen.findByRole("alert")).toHaveTextContent("That link has expired.");
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(screen.queryByRole("button")).toBeNull();
    expect(trackNewsletterSubscribe).not.toHaveBeenCalled();
  });

  it("keeps the button for a retry when the server fails", async () => {
    answer(502, { success: false, message: "Please try again." });
    render(<NewsletterConfirm />);
    await userEvent.click(screen.getByRole("button"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Please try again.");
    expect(screen.getByRole("button", { name: "Confirm my signup" })).toBeEnabled();
  });

  it("has one h1, stays out of search, and takes the token out of the address bar", () => {
    delete window.__newsletterToken;
    window.history.replaceState(null, "", "/newsletter/confirm#token=abc-_1");
    const { container } = render(<NewsletterConfirmPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.robots).toMatchObject({ index: false });
    expect(metadata.referrer).toBe("same-origin");

    // React does not run a script it inserts, so run it the way the parser would.
    new Function(container.querySelector("script")!.innerHTML)();
    expect(window.__newsletterToken).toBe("abc-_1");
    expect(window.location.href).toMatch(/\/newsletter\/confirm$/);
  });
});
