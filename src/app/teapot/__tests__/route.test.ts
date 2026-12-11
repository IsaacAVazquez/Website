/**
 * @jest-environment node
 */
import { GET } from "../route";

describe("GET /teapot", () => {
  it("answers 418 with a plain text note", async () => {
    const response = GET();

    expect(response.status).toBe(418);
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    const body = await response.text();
    expect(body.startsWith("418 I'm a teapot\n")).toBe(true);
    expect(body).toContain("RFC 2324");
  });

  describe("on the RFC's birthday", () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    // Only the clock is faked, so reading the response body still resolves.
    const at = (iso: string) => jest.useFakeTimers({ now: new Date(iso), doNotFake: ["nextTick", "queueMicrotask", "setImmediate", "setTimeout"] });

    it("counts the years since 1998 on April 1 by the server's clock", async () => {
      at("2027-04-01T12:00:00Z");
      const response = GET();

      expect(response.status).toBe(418);
      expect(await response.text()).toContain("Today is April 1, so the RFC turns 29 today.");
    });

    it("says nothing about it the day before or the day after", async () => {
      at("2027-03-31T23:59:59Z");
      expect(await GET().text()).not.toContain("April 1,");

      at("2027-04-02T00:00:00Z");
      expect(await GET().text()).not.toContain("April 1,");
    });
  });
});
