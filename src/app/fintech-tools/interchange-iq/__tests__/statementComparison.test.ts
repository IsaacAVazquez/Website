import { compareStatementToQuote } from "../statementComparison";

const statement = {
  sales: 50_000,
  transactionCount: 600,
  transactionFees: 1_545,
  otherFees: 30,
};

describe("compareStatementToQuote", () => {
  it("uses the statement's exact sales and count to price a flat quote", () => {
    const result = compareStatementToQuote(statement, {
      ratePercent: 2.5,
      feePerTransaction: 0.25,
      otherFees: 10,
      passThroughFees: 0,
    });

    expect(result.paid).toEqual({ transactionCents: 154_500, otherCents: 3_000, totalCents: 157_500 });
    expect(result.quoted).toEqual({ transactionCents: 140_000, otherCents: 1_000, totalCents: 141_000 });
    expect(result.differenceCents).toBe(-16_500);
  });

  it("carries stated interchange and card network fees over once", () => {
    const result = compareStatementToQuote(statement, {
      ratePercent: 0.45,
      feePerTransaction: 0.07,
      otherFees: 45,
      passThroughFees: 950,
    });

    expect(result.quoteCharges).toEqual({ rateCents: 22_500, perTransactionCents: 4_200, passThroughCents: 95_000 });
    expect(result.quoted.totalCents).toBe(126_200);
    expect(result.differenceCents).toBe(-31_300);
  });

  it("rounds each monthly charge to cents before adding or comparing fees", () => {
    const result = compareStatementToQuote({
      sales: 10,
      transactionCount: 1,
      transactionFees: 0.16,
      otherFees: 0,
    }, {
      ratePercent: 1.45,
      feePerTransaction: 0.005,
      otherFees: 0,
      passThroughFees: 0,
    });

    expect(result.quoteCharges).toEqual({ rateCents: 15, perTransactionCents: 1, passThroughCents: 0 });
    expect(result.quoted.totalCents).toBe(16);
    expect(result.differenceCents).toBe(0);
  });
});
