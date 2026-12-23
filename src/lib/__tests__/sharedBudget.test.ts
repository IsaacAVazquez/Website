/**
 * @jest-environment node
 */
jest.mock("@netlify/blobs", () => ({ getStore: jest.fn() }));

import { getStore } from "@netlify/blobs";
import {
  resetSharedBudgetsForTesting,
  spendSharedBudget,
  takeFromSharedBudget,
} from "@/lib/sharedBudget";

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

it("gives units back, and never below zero", async () => {
  await spendSharedBudget(budget, { client: "a", cost: 2 });
  await spendSharedBudget(budget, { client: "a", cost: -1 });
  await expect(spendSharedBudget(budget, { client: "a" })).resolves.toBe(true);
  await expect(spendSharedBudget(budget, { client: "a" })).resolves.toBe(false);

  jest.setSystemTime(Date.now() + 60_000);
  await spendSharedBudget(budget, { client: "a", cost: -1 });
  await expect(spendSharedBudget(budget, { client: "a", cost: 3 })).resolves.toBe(false);
  await expect(spendSharedBudget(budget, { cost: 4 })).resolves.toBe(false);
});

it("grants what is left of a client's share", async () => {
  await expect(takeFromSharedBudget(budget, { client: "a", cost: 5 })).resolves.toBe(2);
  await expect(takeFromSharedBudget(budget, { client: "a", cost: 5 })).resolves.toBe(0);
  await expect(takeFromSharedBudget(budget, { client: "b", cost: 5 })).resolves.toBe(1);
});

it("counts every /64 in an IPv6 /48 as one client", async () => {
  await expect(spendSharedBudget(budget, { client: "2001:db8:1:1::/64" })).resolves.toBe(true);
  await expect(spendSharedBudget(budget, { client: "2001:db8:1:2::/64" })).resolves.toBe(true);
  await expect(spendSharedBudget(budget, { client: "2001:db8:1:3::/64" })).resolves.toBe(false);
  await expect(spendSharedBudget(budget, { client: "2001:db8:2:1::/64" })).resolves.toBe(true);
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

  it("lets every caller through a collision when the budget covers them", async () => {
    const store = fakeStore();
    (getStore as jest.Mock).mockReturnValue(store);
    const results = await Promise.all(
      Array.from({ length: 12 }, () => spendSharedBudget({ ...budget, limit: 60 }))
    );
    expect(results.filter(Boolean).length).toBeGreaterThan(8);
    expect(store.read()).toMatchObject({ used: results.filter(Boolean).length });
  });

  it("counts in this process when the store refuses the write", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    (getStore as jest.Mock).mockReturnValue({
      getWithMetadata: jest.fn().mockResolvedValue(null),
      // What @netlify/blobs 11 answers for a 401, 403, 409, or 413.
      setJSON: jest.fn().mockResolvedValue({ modified: true, etag: "" }),
    });
    const spent = [];
    for (let i = 0; i < 4; i += 1) spent.push(await spendSharedBudget(budget));
    expect(spent).toEqual([true, true, true, false]);
  });

  it("stores client ids hashed", async () => {
    const store = fakeStore();
    (getStore as jest.Mock).mockReturnValue(store);
    await spendSharedBudget(budget, { client: "203.0.113.9" });
    expect(JSON.stringify(store.read())).not.toContain("203.0.113.9");
  });

  it("stops waiting for a slow store at the caller's limit", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    (getStore as jest.Mock).mockReturnValue({
      getWithMetadata: jest.fn(() => new Promise(() => {})),
    });
    const started = performance.now();
    await expect(spendSharedBudget(budget, { timeoutMs: 50 })).resolves.toBe(true);
    expect(performance.now() - started).toBeLessThan(1_000);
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
