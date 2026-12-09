import { withRetry } from "../fetchRetry";

function httpError(status: number, retryAfter?: string) {
  return Object.assign(new Error(`HTTP ${status}`), {
    status,
    headers: new Headers(retryAfter ? { "retry-after": retryAfter } : {}),
  });
}

// Runs withRetry with every pause resolved at once, and returns the waits it asked for.
async function waitsFor(errors: Error[]): Promise<{ waits: number[]; calls: number; failed: boolean }> {
  const waits: number[] = [];
  jest.spyOn(Math, "random").mockReturnValue(0);
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(global, "setTimeout").mockImplementation(((callback: () => void, ms: number) => {
    waits.push(ms);
    callback();
    return 0;
  }) as typeof setTimeout);
  let calls = 0;
  let failed = false;
  try {
    await withRetry("test", async () => {
      const error = errors[calls];
      calls += 1;
      if (error) throw error;
      return "ok";
    });
  } catch {
    failed = true;
  }
  return { waits, calls, failed };
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("withRetry", () => {
  it("waits the seconds a 429 asks for, capped at two minutes", async () => {
    expect((await waitsFor([httpError(429, "40")])).waits).toEqual([40_000]);
    expect((await waitsFor([httpError(429, "3600")])).waits).toEqual([120_000]);
  });

  it("falls back to its own schedule when Retry-After is malformed", async () => {
    expect((await waitsFor([httpError(429, "5.5")])).waits).toEqual([1500]);
  });

  it("retries a 503 on the exponential schedule and stops at once on a 404", async () => {
    expect(await waitsFor([httpError(503), httpError(503)])).toEqual({
      waits: [1500, 3000],
      calls: 3,
      failed: false,
    });
    expect(await waitsFor([httpError(404)])).toEqual({ waits: [], calls: 1, failed: true });
  });
});
