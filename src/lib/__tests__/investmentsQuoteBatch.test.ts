/**
 * @jest-environment node
 */
import { fakeBlobStore } from "./fixtures/fakeBlobStore";

const realFetch = global.fetch;
const NOW = Date.UTC(2026, 11, 22, 15, 0, 0);
let store: ReturnType<typeof fakeBlobStore>;
let price: number;
// jest.resetModules() clears a mock that sits on `global`, so the count lives here.
let providerCalls: number;

/** A fresh module graph, which is what another function instance has. */
async function newInstance() {
  jest.resetModules();
  jest.doMock("@netlify/blobs", () => ({ getStore: () => store }));
  return (await import("@/lib/investmentsQuoteBatch")).fetchQuotesWithConcurrency;
}

const names = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}${i}`);

beforeEach(() => {
  store = fakeBlobStore();
  price = 100;
  providerCalls = 0;
  process.env.FINNHUB_API_KEY = "test-key";
  globalThis.netlifyBlobsContext = "context";
  jest.useFakeTimers({ now: NOW, doNotFake: ["setTimeout", "clearTimeout"] });
  global.fetch = (async () => {
    providerCalls += 1;
    return Response.json({ c: price, d: 0, dp: 0, h: price, l: price, o: price, pc: price, t: Date.now() / 1000 });
  }) as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
  jest.dontMock("@netlify/blobs");
  global.fetch = realFetch;
  delete globalThis.netlifyBlobsContext;
  delete process.env.FINNHUB_API_KEY;
  delete process.env.FINNHUB_CALLS_PER_MINUTE;
});

it("asks the provider once for a symbol however many instances are asked for it", async () => {
  for (let i = 0; i < 5; i += 1) {
    const { quotes, rateLimited } = await (await newInstance())(["AAPL", "MSFT"], undefined, `client-${i}`);
    expect(quotes.map((quote) => [quote.symbol, quote.price])).toEqual([["AAPL", 100], ["MSFT", 100]]);
    expect(rateLimited).toBe(false);
  }
  expect(providerCalls).toBe(2);
});

it("reads and writes the shared quotes once per request, not once per symbol", async () => {
  await (await newInstance())(names("A", 25), undefined, "client");
  // One of each for the quotes and one for the budget.
  expect(store.getWithMetadata).toHaveBeenCalledTimes(2);
  expect(store.setJSON).toHaveBeenCalledTimes(2);
});

it("keeps the whole site under the budget and one client under its share of it", async () => {
  const first = await (await newInstance())(names("A", 25), undefined, "greedy");
  const second = await (await newInstance())(names("B", 25), undefined, "greedy");
  expect(first.rateLimited).toBe(false);
  // The second request gets what is left of the client's 45, not a refusal.
  expect(second.rateLimited).toBe(true);
  expect(second.quotes.filter((quote) => !quote.error)).toHaveLength(20);
  expect(second.quotes[24].error).toMatch(/few minutes/);
  expect(providerCalls).toBe(45);

  expect((await (await newInstance())(["C1"], undefined, "visitor")).quotes[0].price).toBe(100);
  for (let i = 0; i < 10; i += 1) await (await newInstance())(names(`D${i}X`, 10), undefined, `other-${i}`);
  expect(providerCalls).toBe(50);
});

it("takes the budget from FINNHUB_CALLS_PER_MINUTE", async () => {
  process.env.FINNHUB_CALLS_PER_MINUTE = "10";
  expect((await (await newInstance())(names("A", 9), undefined, "a")).rateLimited).toBe(false);
  expect((await (await newInstance())(names("B", 3), undefined, "b")).rateLimited).toBe(true);
});

it("serves a refused symbol its last shared quote, marked as saved and with its own trade time, for ten minutes", async () => {
  process.env.FINNHUB_CALLS_PER_MINUTE = "2";
  await (await newInstance())(["AAPL"], undefined, "a");

  jest.setSystemTime(NOW + 5 * 60_000);
  price = 200;
  await (await newInstance())(["MSFT", "NVDA"], undefined, "b");
  const refused = await (await newInstance())(["AAPL"], undefined, "c");
  expect(refused.rateLimited).toBe(true);
  expect(refused.quotes[0]).toMatchObject({ price: 100, asOf: new Date(NOW).toISOString(), isFallback: true });
  expect(refused.quotes[0].error).toBeUndefined();

  jest.setSystemTime(NOW + 10 * 60_000);
  await (await newInstance())(["MSFT", "NVDA"], undefined, "b");
  const expired = await (await newInstance())(["AAPL"], undefined, "c");
  expect(expired.quotes[0]).toMatchObject({ price: 0, error: expect.stringMatching(/few minutes/) });
});

it("prices the symbols nobody has priced first and then the oldest", async () => {
  process.env.FINNHUB_CALLS_PER_MINUTE = "2";
  const live = async (minute: number) => {
    jest.setSystemTime(NOW + minute * 60_000);
    // The client changes so that only the site's two calls a minute bind.
    const fetchQuotes = await newInstance();
    const { quotes } = await fetchQuotes(names("A", 5), undefined, `client-${minute}`);
    const rest = await fetchQuotes(names("A", 5), undefined, `rest-${minute}`);
    expect(rest.quotes.length).toBe(5);
    return [...quotes, ...rest.quotes].filter((quote) => !quote.error && !quote.isFallback).map((quote) => quote.symbol);
  };
  expect(new Set(await live(0))).toEqual(new Set(["A0", "A1"]));
  expect(new Set(await live(2))).toEqual(new Set(["A2", "A3"]));
  expect(new Set(await live(4))).toEqual(new Set(["A4", "A0"]));
  expect(new Set(await live(6))).toEqual(new Set(["A1", "A2"]));
});

it("keeps the quotes of two batches that finish together", async () => {
  const [first, second] = [await newInstance(), await newInstance()];
  await Promise.all([first(names("A", 20), undefined, "a"), second(names("B", 20), undefined, "a")]);
  const saved = store.entries.get("investment-quotes")?.data as { value: object };
  expect(Object.keys(saved.value)).toHaveLength(40);
});

it("leaves the shared quotes alone when it could not read them", async () => {
  await (await newInstance())(names("A", 5), undefined, "a");
  store.getWithMetadata.mockRejectedValueOnce(new Error("no answer"));
  expect((await (await newInstance())(["B0"], undefined, "a")).quotes[0].price).toBe(100);
  const saved = store.entries.get("investment-quotes")?.data as { value: object };
  expect(Object.keys(saved.value)).toEqual(names("A", 5));
});

it("asks the provider again once a shared quote is a minute old", async () => {
  await (await newInstance())(["AAPL"], undefined, "a");
  price = 101;
  jest.setSystemTime(NOW + 59_000);
  expect((await (await newInstance())(["AAPL"], undefined, "a")).quotes[0].price).toBe(100);
  jest.setSystemTime(NOW + 60_000);
  expect((await (await newInstance())(["AAPL"], undefined, "a")).quotes[0].price).toBe(101);
});

it.each([
  ["hangs", Infinity],
  ["takes 2.8 seconds a call", 2_800],
])("prices everything inside the six second budget when the store %s", async (_, delayMs) => {
  const fetchQuotes = await newInstance();
  jest.useFakeTimers();
  const slowly = <T,>(answer: T) =>
    new Promise<T>((resolve) => {
      if (Number.isFinite(delayMs)) setTimeout(resolve, delayMs, answer);
    });
  store.getWithMetadata.mockImplementation(() => slowly(null));
  store.setJSON.mockImplementation(() => slowly({ modified: true, etag: "v1" }));
  jest.spyOn(console, "error").mockImplementation(() => undefined);

  // Five calls at a time take the provider two and a half seconds for 25 symbols.
  const answerNow = global.fetch;
  global.fetch = (async (...args: Parameters<typeof fetch>) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    return answerNow(...args);
  }) as typeof fetch;

  let answer: Awaited<ReturnType<typeof fetchQuotes>> | undefined;
  void fetchQuotes(names("A", 25), undefined, "a").then((result) => (answer = result));
  await jest.advanceTimersByTimeAsync(6_000);
  jest.restoreAllMocks();

  // The provider still gets its turn, on this process's own count.
  expect(answer?.quotes.filter((quote) => quote.price === 100)).toHaveLength(25);
});
