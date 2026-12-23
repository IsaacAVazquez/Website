import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewsletterSignup } from "../NewsletterSignup";
import { trackNewsletterSubscribe } from "@/lib/analytics";

jest.mock("@/lib/analytics", () => ({
  trackNewsletterSubscribe: jest.fn(),
}));

const originalFetch = global.fetch;

describe("NewsletterSignup", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("submits the source, points to the inbox, and counts no subscriber yet", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        message: "Check your inbox.",
      }),
    }) as unknown as typeof fetch;
    const user = userEvent.setup();

    render(<NewsletterSignup source="agent_build_index" />);
    await user.type(
      screen.getByRole("textbox", { name: "Email address" }),
      "reader@example.com"
    );
    await user.click(screen.getByRole("button", { name: "Join the list" }));

    await screen.findByText("Check your inbox.");
    expect(screen.getByRole("status")).toHaveFocus();
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/newsletter/subscribe",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"source":"agent_build_index"'),
      })
    );
    expect(trackNewsletterSubscribe).not.toHaveBeenCalled();
  });

  it("disables nothing that holds focus while the request runs", async () => {
    global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    render(<NewsletterSignup source="writing" />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Email address" }),
      "reader@example.com{Enter}"
    );
    expect(screen.getByRole("textbox", { name: "Email address" })).toBeEnabled();
    const button = screen.getByRole("button", { name: "Sending…" });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the form available when the endpoint rejects the signup", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        success: false,
        message: "Email signup is temporarily unavailable.",
      }),
    }) as unknown as typeof fetch;
    const user = userEvent.setup();

    render(<NewsletterSignup source="writing" />);
    await user.type(
      screen.getByRole("textbox", { name: "Email address" }),
      "reader@example.com"
    );
    await user.click(screen.getByRole("button", { name: "Join the list" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Email signup is temporarily unavailable."
      );
    });
    expect(screen.getByRole("button", { name: "Join the list" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Join the list" })).toHaveFocus();
    expect(trackNewsletterSubscribe).not.toHaveBeenCalled();
  });
});
