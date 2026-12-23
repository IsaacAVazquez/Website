/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import * as route from "../route";
import { logger } from "@/lib/logger";
import { createConfirmationToken } from "@/lib/newsletterSubscription";
import { newsletterRateLimiter } from "@/lib/rateLimit";

const { POST } = route;
const mockFetch = jest.fn();
const originalFetch = global.fetch;
global.fetch = mockFetch;

jest.mock("@/lib/logger", () => ({
  logger: { error: jest.fn() },
}));

const KEY = "re_test";
const EMAIL = "reader@example.com";
const CONTACT = "https://api.resend.com/contacts/reader%40example.com";

function request(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost/api/newsletter/confirm", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

/** Answer the calls to Resend with these statuses, in order. */
function resendAnswers(...statuses: number[]) {
  for (const status of statuses) mockFetch.mockResolvedValueOnce(new Response("{}", { status }));
}

const calls = () =>
  mockFetch.mock.calls.map(([url, init]) => [init.method, url, init.body && JSON.parse(init.body)]);

const goodToken = () => createConfirmationToken(KEY, EMAIL, "agent_build_index");

describe("newsletter confirm route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
    newsletterRateLimiter.reset();
    process.env.RESEND_CONTACTS_API_KEY = KEY;
    process.env.RESEND_FROM_EMAIL = "no-reply@example.com";
    process.env.RESEND_NEWSLETTER_SEGMENT_ID = "seg_test";
  });

  afterEach(() => {
    jest.useRealTimers();
    delete process.env.RESEND_CONTACTS_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.RESEND_NEWSLETTER_SEGMENT_ID;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("creates a new contact, opted in and in the segment", async () => {
    resendAnswers(404, 201);
    const response = await POST(request({ token: goodToken() }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      message: "You are on the list.",
      source: "agent_build_index",
    });
    expect(calls()).toEqual([
      ["PATCH", CONTACT, { unsubscribed: false }],
      [
        "POST",
        "https://api.resend.com/contacts",
        { email: EMAIL, unsubscribed: false, segments: [{ id: "seg_test" }] },
      ],
    ]);
  });

  it("resubscribes a contact that already exists and adds it to the segment", async () => {
    resendAnswers(200, 201);
    const response = await POST(request({ token: goodToken() }));
    expect(response.status).toBe(200);
    expect(calls()).toEqual([
      ["PATCH", CONTACT, { unsubscribed: false }],
      ["POST", `${CONTACT}/segments/seg_test`, undefined],
    ]);
  });

  it("still confirms, and logs, when the segment refuses a contact who is opted in", async () => {
    resendAnswers(200, 409);
    expect((await POST(request({ token: goodToken() }))).status).toBe(200);
    expect(logger.error).toHaveBeenCalled();
  });

  it("exports no GET, so opening an address never subscribes anyone", () => {
    expect(Object.keys(route)).toEqual(["POST"]);
  });

  it("refuses an altered token", async () => {
    const bytes = Buffer.from(goodToken(), "base64url");
    for (const index of [0, 20, bytes.length - 1]) {
      const altered = Buffer.from(bytes);
      altered[index] ^= 1;
      expect((await POST(request({ token: altered.toString("base64url") }))).status).toBe(400);
    }
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("never encrypts twice with the same nonce", () => {
    const nonce = () => Buffer.from(goodToken(), "base64url").subarray(0, 12).toString("hex");
    expect(nonce()).not.toBe(nonce());
  });

  it("limits one client to five presses an hour", async () => {
    for (let index = 0; index < 5; index += 1) {
      expect((await POST(request({ token: "abc" }))).status).toBe(400);
    }
    expect((await POST(request({ token: goodToken() }))).status).toBe(429);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("refuses a token from another key", async () => {
    const token = createConfirmationToken("re_other", EMAIL, "writing");
    expect((await POST(request({ token }))).status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("refuses a token after a day", async () => {
    const token = goodToken();
    jest.useFakeTimers({ now: Date.now() + 24 * 60 * 60 * 1000 + 1, doNotFake: ["nextTick"] });
    expect((await POST(request({ token }))).status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it.each([{}, { token: "" }, { token: "abc" }, { token: 7 }, null, []])(
    "refuses the body %p",
    async (body) => {
      expect((await POST(request(body))).status).toBe(400);
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );

  it("refuses text/plain and a foreign origin", async () => {
    const token = goodToken();
    expect((await POST(request({ token }, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await POST(request({ token }, { origin: "https://evil.example" }))).status).toBe(403);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("asks for a retry when Resend fails, without logging the address or token", async () => {
    const token = goodToken();
    resendAnswers(500);
    expect((await POST(request({ token }))).status).toBe(502);
    const logged = JSON.stringify((logger.error as jest.Mock).mock.calls);
    expect(logged).not.toContain(EMAIL);
    expect(logged).not.toContain(token);
  });

  it("says signup is down for the 400 Resend gives a key that does not exist", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ name: "validation_error", message: "API key is invalid" }), { status: 400 })
    );
    expect((await POST(request({ token: goodToken() }))).status).toBe(503);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("says signup is down for a refused key or missing settings", async () => {
    resendAnswers(401);
    expect((await POST(request({ token: goodToken() }))).status).toBe(503);
    delete process.env.RESEND_CONTACTS_API_KEY;
    expect((await POST(request({ token: goodToken() }))).status).toBe(503);
  });
});
