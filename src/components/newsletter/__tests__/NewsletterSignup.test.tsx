import { render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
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

  // A disabled submit button also stops Enter in the field, which would put the address in the page's URL.
  it("arrives with its button disabled and takes a press once the scripts have run", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(<NewsletterSignup source="writing" />);
    document.body.append(container);
    const button = screen.getByRole("button", { name: "Join the list" });
    expect(button).toBeDisabled();

    render(<NewsletterSignup source="writing" />, { container, hydrate: true });
    expect(button).toBeEnabled();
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

  it.each([
    ["the connection drops", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["the answer is a web page", () => Promise.resolve({ ok: false, json: () => Promise.reject(new SyntaxError("Unexpected token")) })],
  ])("says so in its own words when %s", async (_, answer) => {
    global.fetch = jest.fn(answer) as unknown as typeof fetch;
    render(<NewsletterSignup source="writing" />);
    await userEvent.type(screen.getByRole("textbox", { name: "Email address" }), "reader@example.com{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("I could not save that signup. Please try again.");
  });
});
