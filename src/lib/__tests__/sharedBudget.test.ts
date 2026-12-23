/**
 * @jest-environment node
 */
jest.mock("@netlify/blobs", () => ({ getStore: jest.fn() }));

import { getStore } from "@netlify/blobs";
import { resetSharedBudgetsForTesting, spendSharedBudget } from "@/lib/sharedBudget";

const budget = { name: "test", limit: 3, perClient: 2, windowMs: 60_000 };

/** An in-memory stand-in with the store's conditional writes. */
function fakeStore() {
  let data: unknown = null;
  let version = 0;
  return {
    getWithMetadata: jest.fn(async () =>
      version ? { data: structuredClone(data), etag: `v${version}`, metadata: {} } : null
    ),
    setJSON: jest.fn(async (_key: string, value: unknown, options: { onlyIfMatch?: string; onlyIfNew?: boolean }) => {
      const matches = options.onlyIfNew ? version === 0 : options.onlyIfMatch === `v${version}`;
      if (!matches) return { modified: false };
      data = value;
      version += 1;
      return { modified: true, etag: `v${version}` };
    }),
    read: () => data,
  };
}

beforeEach(() => {
  resetSharedBudgetsForTesting();
  jest.useFakeTimers({ now: 1_000_000_000_000, doNotFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  delete globalThis.netlifyBlobsContext;
});

describe("off Netlify", () => {
  it("counts in memory, caps one client, and refills in the next window", async () => {
    await expect(spendSharedBudget(budget, { client: "a" })).resolves.toBe(true);
    await expect(spendSharedBudget(budget, { client: "a" })).resolves.toBe(true);
    await expect(spendSharedBudget(budget, { client: "a" })).resolves.toBe(false);
    await expect(spendSharedBudget(budget, { client: "b" })).resolves.toBe(true);
    await expect(spendSharedBudget(budget, { client: "c" })).resolves.toBe(false);

    jest.setSystemTime(Date.now() + 60_000);
    await expect(spendSharedBudget(budget, { client: "a", cost: 2 })).resolves.toBe(true);
    await expect(spendSharedBudget(budget, { cost: 2 })).resolves.toBe(false);
  });
});

describe("on Netlify", () => {
  beforeEach(() => {
    globalThis.netlifyBlobsContext = "context";
  });

  it("never spends past the limit when calls race", async () => {
    const store = fakeStore();
    (getStore as jest.Mock).mockReturnValue(store);

    const results = await Promise.all(
      Array.from({ length: 12 }, (_, index) => spendSharedBudget(budget, { client: `client-${index}` }))
    );

    expect(results.filter(Boolean)).toHaveLength(3);
    expect(store.read()).toMatchObject({ used: 3 });
  });

  it("stores client ids hashed", async () => {
    const store = fakeStore();
    (getStore as jest.Mock).mockReturnValue(store);
    await spendSharedBudget(budget, { client: "203.0.113.9" });
    expect(JSON.stringify(store.read())).not.toContain("203.0.113.9");
  });

  it("falls back to this process when the store fails", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    (getStore as jest.Mock).mockReturnValue({
      getWithMetadata: jest.fn().mockRejectedValue(new Error("down")),
    });
    const spent = [];
    for (let i = 0; i < 4; i += 1) spent.push(await spendSharedBudget(budget));
    expect(spent).toEqual([true, true, true, false]);
  });
});
