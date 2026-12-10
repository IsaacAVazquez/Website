const CENTS_PER_DOLLAR = 100;
const QUOTE_SCALE = 10_000;
export const QUOTE_RATE_STEP = 1 / QUOTE_SCALE;

interface Statement {
  sales: number;
  transactionCount: number;
  transactionFees: number;
  otherFees: number;
}

interface Quote {
  ratePercent: number;
  feePerTransaction: number;
  otherFees: number;
  passThroughFees: number;
}

function toCents(dollars: number): number {
  return Math.round(dollars * CENTS_PER_DOLLAR);
}

function feeTotals(transactionCents: number, otherCents: number) {
  return { transactionCents, otherCents, totalCents: transactionCents + otherCents };
}

function roundedCents(numerator: bigint, denominator: bigint): number {
  return Number((numerator + denominator / 2n) / denominator);
}

export function compareStatementToQuote(statement: Statement, quote: Quote) {
  const salesCents = toCents(statement.sales);
  const rateUnits = BigInt(Math.round(quote.ratePercent * QUOTE_SCALE));
  const perTransactionUnits = BigInt(Math.round(quote.feePerTransaction * QUOTE_SCALE));
  // Round each charge on the monthly totals, using integer math so half cents round up.
  const rateCents = roundedCents(BigInt(salesCents) * rateUnits, 100n * BigInt(QUOTE_SCALE));
  const perTransactionCents = roundedCents(
    BigInt(statement.transactionCount) * perTransactionUnits * BigInt(CENTS_PER_DOLLAR),
    BigInt(QUOTE_SCALE),
  );
  const passThroughCents = toCents(quote.passThroughFees);
  const paid = feeTotals(toCents(statement.transactionFees), toCents(statement.otherFees));
  const quoted = feeTotals(rateCents + perTransactionCents + passThroughCents, toCents(quote.otherFees));

  return {
    paid,
    quoted,
    salesCents,
    quoteCharges: { rateCents, perTransactionCents, passThroughCents },
    differenceCents: quoted.totalCents - paid.totalCents,
  };
}
