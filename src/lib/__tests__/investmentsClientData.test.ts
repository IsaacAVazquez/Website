import {
  clearClientInvestmentDataCaches,
  getClientInvestmentPrices,
  getClientInvestmentSnapshot,
} from "../investmentsClientData";

const FILES: Record<string, unknown> = {
  "/data/investments/index.json": { lastUpdated: "2026-12-23T00:00:00.000Z", symbols: ["AAPL", "MSFT"] },
  "/data/investments/AAPL/prices.json": {
    shortName: "Apple Inc.",
    sector: "Technology",
    dates: ["2026-12-21", "2026-12-22"],
    closes: [340, 348.22],
  },
  "/data/investments/AAPL/snapshot.json": { symbol: "AAPL", sections: { info: { shortName: "Apple Inc." } } },
};

const requests: string[] = [];
const originalFetch = global.fetch;

beforeEach(() => {
  requests.length = 0;
  clearClientInvestmentDataCaches();
  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    requests.push(url);
    return { ok: url in FILES, status: url in FILES ? 200 : 404, json: async () => FILES[url] } as Response;
  });
});

afterEach(() => {
  global.fetch = originalFetch;
});

it("pairs each close with its date, reads the small file once, and never asks for the snapshot", async () => {
  const [prices] = await Promise.all([getClientInvestmentPrices("aapl"), getClientInvestmentPrices("AAPL")]);
  expect(prices).toEqual({
    shortName: "Apple Inc.",
    sector: "Technology",
    prices: [
      { date: "2026-12-21", close: 340 },
      { date: "2026-12-22", close: 348.22 },
    ],
  });
  await getClientInvestmentPrices("AAPL");
  expect(requests).toEqual(["/data/investments/index.json", "/data/investments/AAPL/prices.json"]);
});

it("keeps the prices and the snapshot of one symbol apart", async () => {
  await getClientInvestmentPrices("AAPL");
  expect((await getClientInvestmentSnapshot("AAPL")).sections.info).toEqual({ shortName: "Apple Inc." });
});

it("fails for a symbol with no price file as it does for one with no snapshot", async () => {
  const message = "Curated research data for MSFT is temporarily unavailable.";
  await expect(getClientInvestmentPrices("MSFT")).rejects.toMatchObject({ message, status: 503 });
  await expect(getClientInvestmentSnapshot("MSFT")).rejects.toMatchObject({ message, status: 503 });
  await expect(getClientInvestmentPrices("ZZZZ")).rejects.toMatchObject({ status: 404 });
});
