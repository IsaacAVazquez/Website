#!/usr/bin/env node
/**
 * The freshness and quality gate update-investments.yml runs on
 * public/data/investments before it commits a refresh. It stops at the first
 * failed check, the way the inline step it replaced did.
 *
 * assessInvestmentsIndex takes the index, a reader for one symbol's snapshot,
 * and the current time, and returns what the step prints, so the rules can be
 * tested on small fixtures. The CLI reads the files, prints the result, writes
 * the step outputs, and sets the exit code.
 */
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = "public/data/investments";
const DAY_MS = 86400000;
const ROTATION_MAX_AGE_DAYS = 21;
const QUALITY_THRESHOLD = 0.8;
const MAX_PRICE_AGE_DAYS = 7;

const countOf = (value, entries, predicate) =>
  Number.isInteger(value) ? value : Array.isArray(entries) ? entries.filter(predicate).length : 0;

/**
 * @param {any} index the parsed index.json
 * @param {(symbol: string) => any} readSnapshot parsed snapshot.json for a symbol (may throw)
 * @param {number} now epoch milliseconds
 * @returns {{ lines: string[], error: string | null, outputs: Record<string, number> | null }}
 */
export function assessInvestmentsIndex(index, readSnapshot, now) {
  const lines = [];
  const fail = (message) => ({ lines, error: message, outputs: null });

  const lastUpdated = new Date(index.lastUpdated);
  const ageHours = (now - lastUpdated.getTime()) / (1000 * 60 * 60);
  const successCount = Array.isArray(index.symbols) ? index.symbols.length : 0;
  const failedCount = Array.isArray(index.failed) ? index.failed.length : 0;
  const freshCount = countOf(index.freshCount, index.entries, (entry) => !entry.stale);
  const staleCount = countOf(index.staleCount, index.entries, (entry) => entry.stale);
  const partialCount = countOf(index.partialCount, index.entries, (entry) => entry.partial);
  lines.push("Index lastUpdated: " + index.lastUpdated);
  lines.push("Age (hours): " + ageHours.toFixed(2));
  lines.push(
    "Symbols available: " + successCount + " fresh: " + freshCount + " stale: " + staleCount + " unavailable: " +
      failedCount
  );

  if (ageHours > 2) {
    return fail("index.lastUpdated is older than 2 hours after a refresh run. The Python fetch likely failed silently.");
  }
  if (successCount === 0) {
    return fail("index.symbols is empty. The Python fetch produced no successful symbols.");
  }
  if (freshCount === 0) {
    return fail("No symbols refreshed successfully. Refusing to report a stale-only recovery as a successful refresh.");
  }
  if (freshCount + staleCount !== successCount) {
    return fail("Fresh/stale counts do not reconcile with the available symbol count.");
  }
  const staleRatio = staleCount / successCount;
  if (staleRatio > 0.8) {
    lines.push("::warning::" + (staleRatio * 100).toFixed(1) + "% of symbols are using earlier snapshots.");
  }
  if (staleRatio > 0.9) {
    return fail("More than 90% of the research universe is using earlier snapshots.");
  }

  // Prices come from one query for the whole universe, so they do not wait on
  // the rotation the other sections use. index.lastUpdated is the time of the
  // run and says nothing about the dates of the data: on 2026-09-15 it read
  // three seconds old while 119 of 151 prices were a month or two old.
  const priceHealth = index.priceHealth || {};
  const pricedTotal = (priceHealth.pricedCount || 0) + (priceHealth.missingCount || 0);
  const recentPriceShare = pricedTotal > 0 ? (priceHealth.recentCount || 0) / pricedTotal : 0;
  lines.push(
    "Symbols with a price inside " + (priceHealth.maxAgeDays || 7) + " days: " + (priceHealth.recentCount || 0) +
      " of " + pricedTotal + " · oldest " + (priceHealth.oldestAsOf || "unknown")
  );
  if (recentPriceShare < 0.95) {
    return fail(
      "Only " + (recentPriceShare * 100).toFixed(1) +
        "% of symbols have a recent price (need 95%). The universe price query failed or the provider stopped publishing."
    );
  }

  // partialCount is reported, not gated. The fetch is a budget-limited
  // rotation, so every freshly fetched symbol lands partial (mergeMissingValues
  // flags a whole section on a single absent field) and the flag is then
  // carried forward on the symbols this run did not fetch. partialCount
  // therefore ratchets toward the full universe regardless of provider health:
  // 37/151 on 2026-07-20, 67/151 on 2026-07-21, and it crossed the old 0.5
  // threshold on 2026-07-22 and then blocked every scheduled commit for 26 days
  // while the fetches themselves were healthy. A real systemic outage is caught
  // by the price-history check below, which measures the snapshots directly
  // instead of a sticky flag.
  const partialRatio = partialCount / successCount;
  lines.push(
    "Symbols carrying one or more retained sections: " + partialCount + " (" + (partialRatio * 100).toFixed(1) + "%)"
  );

  // Fundamentals-outage gate. Removing the old 25%/50% partial gates was right
  // (the sticky flag ratchets toward the full universe on healthy runs and
  // blocked commits for 26 days), but it left a systemic non-price outage,
  // every ticker's fundamentals coming back empty while prices keep working,
  // committing green forever. This gauge is the backstop: warn past 75% and
  // refuse to commit past 90%. It counts every symbol whose snapshot holds
  // reused fundamentals, and a symbol this run did not fetch keeps the list
  // from its last full fetch, so the count is cumulative and not a reading of
  // this run alone. It read 28 of 151 on all fourteen commits from 2026-10-27
  // to 2026-11-21, on runs that fetched 43 to 94 symbols, so a total outage
  // would likely take two or three runs to cross 90%. Counting only the
  // symbols fetched this run would trip sooner, but the same 28 reuse
  // fundamentals whenever they are fetched and they made up 28 of the 43
  // fetched on 2026-11-17, so a healthy short run could cross 90% that way.
  const retainedFundamentals = Array.isArray(index.entries)
    ? index.entries.filter(
        (entry) => Array.isArray(entry.retainedSections) && entry.retainedSections.includes("fundamentals")
      ).length
    : 0;
  const retainedFundamentalsRatio = successCount > 0 ? retainedFundamentals / successCount : 0;
  lines.push(
    "Symbols holding reused fundamentals: " + retainedFundamentals + " (" +
      (retainedFundamentalsRatio * 100).toFixed(1) + "%)"
  );
  if (retainedFundamentalsRatio > 0.75) {
    lines.push(
      "::warning::" + (retainedFundamentalsRatio * 100).toFixed(1) +
        "% of symbols are reusing earlier fundamentals; the non-price sections may be degrading."
    );
  }
  if (retainedFundamentalsRatio > 0.9) {
    return fail(
      "More than 90% of the research universe is reusing earlier fundamentals. Likely a systemic non-price outage; refusing to commit a degraded snapshot."
    );
  }

  // The rotation check. A symbol the budget did not reach keeps the date of
  // its last full fetch in asOf. A run fully fetched 31, 35, and 62 of the 151
  // symbols on 2026-09-15 and twice on 2026-09-29, so five runs a week cover
  // the universe in about a week, and a symbol past ROTATION_MAX_AGE_DAYS
  // means the rotation is not keeping up or the symbol fails every time. On
  // 2026-09-29 the oldest was 74 days, after two months of failed runs, and
  // nothing reported it. The snapshots are still committed, since current
  // prices beside older sections are the best the page can show, and a later
  // step fails the run.
  const overdue = (Array.isArray(index.entries) ? index.entries : [])
    .filter((entry) => entry.stale === true && typeof entry.asOf === "string")
    .map((entry) => ({
      symbol: entry.symbol,
      ageDays: Math.floor((lastUpdated.getTime() - new Date(entry.asOf).getTime()) / DAY_MS),
    }))
    .filter((entry) => entry.ageDays > ROTATION_MAX_AGE_DAYS)
    .sort((a, b) => b.ageDays - a.ageDays);
  lines.push("Symbols more than " + ROTATION_MAX_AGE_DAYS + " days past their last full fetch: " + overdue.length);
  if (overdue.length > 0) {
    lines.push(
      "::warning::" + overdue.length + " symbols are more than " + ROTATION_MAX_AGE_DAYS +
        " days past their last full fetch, led by " +
        overdue
          .slice(0, 10)
          .map((entry) => entry.symbol + " at " + entry.ageDays + " days")
          .join(", ") +
        "."
    );
  }

  // When defeatbeta-api silently returns empty data for every ticker (the
  // documented failure mode after a hang or upstream outage), every symbol
  // still ends up in index.symbols but the resulting snapshots are mostly
  // empty. Catch that by counting symbols whose final snapshot has real price
  // history.
  let withPrice = 0;
  const missingPrice = [];
  const staleEntrySymbols = new Set(
    Array.isArray(index.entries)
      ? index.entries.filter((entry) => entry.stale === true).map((entry) => entry.symbol)
      : []
  );
  const delayedFreshSymbols = [];
  for (const symbol of index.symbols) {
    try {
      const snapshot = readSnapshot(symbol);
      if (snapshot && snapshot.capabilities && snapshot.capabilities.price === true) {
        withPrice += 1;
        const priceAsOf = snapshot.freshness && snapshot.freshness.sections ? snapshot.freshness.sections.price : null;
        const ageDays = priceAsOf
          ? Math.floor((lastUpdated.getTime() - new Date(priceAsOf + "T00:00:00Z").getTime()) / DAY_MS)
          : Number.POSITIVE_INFINITY;
        if (!staleEntrySymbols.has(symbol) && (ageDays < -1 || ageDays > MAX_PRICE_AGE_DAYS)) {
          delayedFreshSymbols.push(symbol + ":" + (priceAsOf || "missing"));
        }
      } else {
        missingPrice.push(symbol);
      }
    } catch {
      missingPrice.push(symbol);
    }
  }
  const ratio = withPrice / successCount;
  lines.push(
    "Symbols with valid price history: " + withPrice + " / " + successCount + " (" + (ratio * 100).toFixed(1) + "%)"
  );
  if (missingPrice.length > 0) {
    lines.push("Symbols missing price (first 20): " + missingPrice.slice(0, 20).join(", "));
  }
  if (ratio < QUALITY_THRESHOLD) {
    return fail(
      "Only " + (ratio * 100).toFixed(1) + "% of symbols have valid price history (threshold: " +
        QUALITY_THRESHOLD * 100 + "%). Likely a silent upstream failure; refusing to commit a degraded snapshot."
    );
  }
  if (delayedFreshSymbols.length > 0) {
    return fail("Symbols marked fresh have delayed price history: " + delayedFreshSymbols.slice(0, 20).join(", "));
  }

  return {
    lines,
    error: null,
    outputs: {
      success_count: successCount,
      fresh_count: freshCount,
      stale_count: staleCount,
      failed_count: failedCount,
      with_price: withPrice,
      rotation_overdue: overdue.length,
    },
  };
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function main() {
  const index = readJson(path.join(DATA_DIR, "index.json"));
  const { lines, error, outputs } = assessInvestmentsIndex(
    index,
    (symbol) => readJson(path.join(DATA_DIR, symbol, "snapshot.json")),
    Date.now()
  );
  for (const line of lines) console.log(line);
  if (error) {
    console.error("::error::" + error);
    process.exit(1);
  }
  if (process.env.GITHUB_OUTPUT) {
    const body = Object.entries(outputs).map(([name, value]) => name + "=" + value + "\n").join("");
    fs.appendFileSync(process.env.GITHUB_OUTPUT, body);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
