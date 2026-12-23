/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { POST } from "../route";
import { logger } from "@/lib/logger";
import { readConfirmationToken } from "@/lib/newsletterSubscription";
import { newsletterRateLimiter } from "@/lib/rateLimit";
import { resetSharedBudgetsForTesting } from "@/lib/sharedBudget";

const mockFetch = jest.fn();
const originalFetch = global.fetch;
global.fetch = mockFetch;

jest.mock("@/lib/logger", () => ({
  logger: { error: jest.fn() },
}));

let nextIp = 1;

function request(
  body: unknown,
  { ip = `203.0.113.${nextIp++}`, headers = {} }: { ip?: string; headers?: Record<string, string> } = {}
): NextRequest {
  return new NextRequest("http://localhost/api/newsletter/subscribe", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-nf-client-connection-ip": ip,
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

const reader = { email: "reader@example.com", source: "agent_build_index" };

describe("newsletter subscribe route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    newsletterRateLimiter.reset();
    resetSharedBudgetsForTesting();
    nextIp = 1;
    process.env.RESEND_CONTACTS_API_KEY = "re_test";
    process.env.RESEND_FROM_EMAIL = "no-reply@example.com";
    mockFetch.mockImplementation(async () => new Response(JSON.stringify({ id: "1" })));
  });

  afterEach(() => {
    delete process.env.RESEND_CONTACTS_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.RESEND_API_KEY;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("emails a confirmation link and creates no contact", async () => {
    const response = await POST(request({ ...reader, email: "  Reader@Example.com " }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      message: expect.stringContaining("Check your inbox"),
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_test");
    const email = JSON.parse(init.body);
    expect(email).toMatchObject({
      from: "Isaac Vazquez <no-reply@example.com>",
      to: ["reader@example.com"],
    });
    // The address travels only inside the encrypted token, after the #.
    expect(email.html).not.toContain("reader@");
    const token = email.html.match(/\/newsletter\/confirm#token=([\w-]+)"/)[1];
    expect(readConfirmationToken("re_test", token)).toEqual(reader);
  });

  it.each(["text/plain", "application/x-www-form-urlencoded", ""])(
    "refuses a %p post",
    async (contentType) => {
      const response = await POST(request(reader, { headers: { "content-type": contentType } }));
      expect(response.status).toBe(415);
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );

  it.each(["https://evil.example", "null", "https://localhost.evil.example"])(
    "refuses the origin %p",
    async (origin) => {
      const response = await POST(request(reader, { headers: { origin } }));
      expect(response.status).toBe(403);
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );

  it.each<Record<string, string>>([
    { origin: "https://isaacvazquez.com" },
    { origin: "http://localhost:3000", host: "localhost:3000" },
    {
      origin: "https://deploy-preview-9--isaacvazquez.netlify.app",
      host: "deploy-preview-9--isaacvazquez.netlify.app",
    },
  ])("accepts the site's own origin %p", async (headers) => {
    const response = await POST(
      request(reader, { headers: { ...headers, "content-type": "application/json; charset=utf-8" } })
    );
    expect(response.status).toBe(200);
  });

  it.each([
    "not-an-email",
    "a<victim@example.com>",
    "a,victim@example.com",
    "victim@localhost",
    null,
  ])("rejects the address %p without calling Resend", async (email) => {
    const response = await POST(request({ email }));
    expect(response.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it.each([null, [], "reader@example.com", 12, true])(
    "rejects non-object JSON body %p without calling Resend",
    async (body) => {
      const response = await POST(request(body));
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({ success: false });
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );

  it("treats the honeypot as a successful no-op", async () => {
    const response = await POST(request({ ...reader, company: "Spam Company" }));
    expect(response.status).toBe(200);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("stops at two emails a day for one inbox and answers the same either way", async () => {
    const answers = [];
    for (const email of ["reader@gmail.com", "rea.der+x@gmail.com", "reader@googlemail.com"]) {
      const response = await POST(request({ email }));
      answers.push([response.status, await response.json()]);
    }
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(answers[2]).toEqual(answers[0]);
  });

  it("limits one client to five attempts an hour", async () => {
    const attempt = (index: number) =>
      POST(request({ email: `reader${index}@example.com` }, { ip: "203.0.113.99" }));
    for (let index = 0; index < 5; index += 1) expect((await attempt(index)).status).toBe(200);

    const refused = await attempt(5);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBeTruthy();

    // A second function instance starts with an empty in-process limiter.
    newsletterRateLimiter.reset();
    const elsewhere = await attempt(6);
    expect(elsewhere.status).toBe(429);
    await expect(elsewhere.json()).resolves.toMatchObject({
      message: "Too many attempts. Please try again later.",
    });
    expect(mockFetch).toHaveBeenCalledTimes(5);
  });

  it("stops at fifty emails a day across the site, for a new address and a known one alike", async () => {
    for (let index = 0; index < 50; index += 1) {
      expect((await POST(request({ email: `reader${index}@example.com` }))).status).toBe(200);
    }
    const fresh = await POST(request({ email: "someone-new@example.com" }));
    const known = await POST(request({ email: "reader1@example.com" }));
    expect(fresh.status).toBe(429);
    expect(known.status).toBe(429);
    expect(await known.json()).toEqual(await fresh.json());
    expect(mockFetch).toHaveBeenCalledTimes(50);
  });

  const sixthOfTheDay = async (email: string) => {
    // An hour apart from the first five, so only the daily share is in the way.
    newsletterRateLimiter.reset();
    jest.useFakeTimers({ now: Date.UTC(2027, 0, 1, 12), doNotFake: ["nextTick"] });
    for (let index = 0; index < 5; index += 1) {
      await POST(request({ email: index < 3 ? email : `other${index}@example.com` }, { ip: "203.0.113.99" }));
    }
    newsletterRateLimiter.reset();
    jest.setSystemTime(Date.UTC(2027, 0, 1, 13));
    const response = await POST(request({ email: "sixth@example.com" }, { ip: "203.0.113.99" }));
    jest.useRealTimers();
    return response;
  };

  it("gives one client five tries a day, and spends one on a refused inbox too", async () => {
    // Three of the five go to one inbox, so the third is refused quietly. A
    // client who got that try back could tell the refused inbox from the rest.
    const response = await sixthOfTheDay("reader@example.com");
    expect(response.status).toBe(429);
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it("counts every address in an IPv6 /48 as one client", async () => {
    for (let index = 0; index < 5; index += 1) {
      const response = await POST(
        request({ email: `reader${index}@example.com` }, { ip: `2001:db8:1:${index}::1` })
      );
      expect(response.status).toBe(200);
    }
    const sixth = await POST(request(reader, { ip: "2001:db8:1:99::1" }));
    expect(sixth.status).toBe(429);
  });

  it("does not charge the site for an inbox it refuses", async () => {
    for (let index = 0; index < 20; index += 1) await POST(request(reader));
    expect(mockFetch).toHaveBeenCalledTimes(2);
    for (let index = 0; index < 48; index += 1) {
      expect((await POST(request({ email: `reader${index}@example.com` }))).status).toBe(200);
    }
    expect((await POST(request({ email: "one-more@example.com" }))).status).toBe(429);
  });

  it("gives the inbox and the site their units back when Resend answers with an error", async () => {
    mockFetch.mockImplementation(async () => new Response("{}", { status: 500 }));
    for (let index = 0; index < 60; index += 1) {
      expect((await POST(request(reader))).status).toBe(502);
    }
    mockFetch.mockImplementation(async () => new Response("{}"));
    expect((await POST(request(reader))).status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(61);
  });

  it("keeps the attempts and the client's share spent when Resend answers with an error", async () => {
    mockFetch.mockImplementation(async () => new Response("{}", { status: 500 }));
    expect((await sixthOfTheDay("reader@example.com")).status).toBe(429);
    expect(mockFetch).toHaveBeenCalledTimes(5);

    resetSharedBudgetsForTesting();
    for (let index = 0; index < 5; index += 1) await POST(request(reader, { ip: "203.0.113.98" }));
    newsletterRateLimiter.reset();
    const sixth = await POST(request(reader, { ip: "203.0.113.98" }));
    await expect(sixth.json()).resolves.toMatchObject({ message: expect.stringContaining("Too many attempts") });
  });

  it("keeps the inbox's units spent when no answer came back", async () => {
    mockFetch.mockRejectedValue(new Error("timed out"));
    expect((await POST(request(reader))).status).toBe(502);
    expect((await POST(request(reader))).status).toBe(502);
    expect((await POST(request(reader))).status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("asks for a retry when Resend cannot be reached", async () => {
    mockFetch.mockRejectedValue(new Error("network unavailable"));
    const response = await POST(request(reader));
    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({ success: false });
  });

  it.each([401, 403])("says the form is off when Resend answers %d", async (status) => {
    mockFetch.mockImplementation(async () => new Response("{}", { status }));
    const response = await POST(request(reader));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      message: expect.stringMatching(/down on my side, so nothing was saved/),
    });
    expect(logger.error).toHaveBeenCalled();
    expect(JSON.stringify((logger.error as jest.Mock).mock.calls)).not.toContain("reader@");
  });

  it.each(["RESEND_CONTACTS_API_KEY", "RESEND_FROM_EMAIL"])(
    "is off without %s, even with a sending key left in the environment",
    async (name) => {
      delete process.env[name];
      process.env.RESEND_API_KEY = "re_sending_only";
      const response = await POST(request(reader));
      expect(response.status).toBe(503);
      expect(logger.error).toHaveBeenCalled();
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );
});
