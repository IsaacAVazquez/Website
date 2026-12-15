import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { formatFee } from "./feeStatement";
import { compareStatementToQuote, QUOTE_RATE_STEP } from "./statementComparison";

interface NumberFieldProps {
  id: string;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  hint?: string;
  disabled?: boolean;
}

function NumberField({
  id,
  label,
  min = 0,
  max = 1_000_000_000,
  step = 0.01,
  defaultValue,
  hint,
  disabled,
}: NumberFieldProps) {
  return (
    <div className="iq-quote-field" hidden={disabled}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode={step === 1 ? "numeric" : "decimal"}
        min={min}
        max={max}
        step={step}
        defaultValue={defaultValue}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        required
      />
      {hint && <p id={`${id}-hint`} className="iq-hint">{hint}</p>}
    </div>
  );
}

const formatCents = (cents: number) => formatFee(cents / 100);

function describeDifference(cents: number) {
  if (cents === 0) return "Same amount";
  return `${formatCents(Math.abs(cents))} ${cents < 0 ? "less" : "more"}`;
}

export function StatementQuoteComparison() {
  const id = useId();
  const [interchangePlus, setInterchangePlus] = useState(false);
  const [comparison, setComparison] = useState<ReturnType<typeof compareStatementToQuote> | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (comparison) resultHeading.current?.focus();
  }, [comparison]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    // Fields have IDs only, so a submit before hydration cannot serialize the amounts.
    const field = (key: string) => form.elements.namedItem(`${id}-${key}`) as HTMLInputElement;
    const statement = {
      sales: field("sales").valueAsNumber,
      transactionCount: field("transactions").valueAsNumber,
      transactionFees: field("paid-transaction").valueAsNumber,
      otherFees: field("paid-other").valueAsNumber,
    };
    const passThroughField = field("pass-through");
    const passThroughFees = interchangePlus ? passThroughField.valueAsNumber : 0;
    if (passThroughFees > statement.transactionFees) {
      passThroughField.setCustomValidity("Enter an amount at or below the transaction fees paid.");
      passThroughField.reportValidity();
      return;
    }

    setComparison(compareStatementToQuote(statement, {
      ratePercent: field("rate").valueAsNumber,
      feePerTransaction: field("per-transaction").valueAsNumber,
      otherFees: field("quote-other").valueAsNumber,
      passThroughFees,
    }));
  }

  function handleChange(event: FormEvent<HTMLFormElement>) {
    const field = event.currentTarget.elements.namedItem(`${id}-pass-through`) as HTMLInputElement;
    field.setCustomValidity("");
    setComparison(null);
  }

  return (
    <section
      className="iq-quote-compare"
      aria-labelledby="compare-quote"
      data-compared={comparison ? "true" : undefined}
    >
      <div className="iq-section-head">
        <h2 id="compare-quote" tabIndex={-1}>Compare a processor quote</h2>
      </div>
      <p className="iq-quote-intro">
        Enter one month of card sales and fees in US dollars. The estimate applies the quote to the same sales and transactions.
      </p>

      <form className="iq-quote-form" onSubmit={handleSubmit} onChange={handleChange}>
        <fieldset>
          <legend>Your statement</legend>
          <NumberField id={`${id}-sales`} label="Card sales ($)" min={0.01} />
          <NumberField id={`${id}-transactions`} label="Transactions" min={1} step={1} />
          <NumberField
            id={`${id}-paid-transaction`}
            label="Transaction fees paid ($)"
            hint="Include interchange and card network fees charged on those transactions."
          />
          <NumberField id={`${id}-paid-other`} label="Monthly and other fees paid ($)" defaultValue={0} />
        </fieldset>

        <fieldset>
          <legend>Competing quote</legend>
          <div className="iq-quote-field iq-quote-pricing">
            <label htmlFor={`${id}-pricing`}>Pricing</label>
            <select
              id={`${id}-pricing`}
              value={interchangePlus ? "interchange-plus" : "flat"}
              onChange={(event) => setInterchangePlus(event.target.value === "interchange-plus")}
            >
              <option value="flat">Flat rate</option>
              <option value="interchange-plus">Interchange plus</option>
            </select>
          </div>
          <NumberField
            id={`${id}-rate`}
            label={interchangePlus ? "Markup on sales (%)" : "Rate on sales (%)"}
            max={100}
            step={QUOTE_RATE_STEP}
          />
          <NumberField
            id={`${id}-per-transaction`}
            label={interchangePlus ? "Markup per transaction ($)" : "Fee per transaction ($)"}
            max={1_000}
            step={QUOTE_RATE_STEP}
          />
          <NumberField id={`${id}-quote-other`} label="Monthly and other quoted fees ($)" defaultValue={0} />
          <NumberField
            id={`${id}-pass-through`}
            label="Interchange and card network fees on statement ($)"
            hint="Enter the portion of transaction fees paid that the statement itemizes as interchange and card network fees. The estimate carries that amount over."
            disabled={!interchangePlus}
          />
        </fieldset>

        <button type="submit" className="iq-quote-submit">Compare fees</button>
      </form>

      {comparison && (
        <section className="iq-quote-result" aria-labelledby={`${id}-result`}>
          <h3 id={`${id}-result`} ref={resultHeading} tabIndex={-1}>
            {comparison.differenceCents === 0
              ? "Fees would stay the same"
              : `The quote would cost ${describeDifference(comparison.differenceCents)} that month`}
          </h3>
          <div className="iq-quote-table-scroll" role="region" aria-label="Monthly fees" tabIndex={0}>
            <table className="iq-quote-table">
              <caption className="sr-only">Payment processing fees for the month</caption>
              <thead>
                <tr><th scope="col">Fee</th><th scope="col">Paid</th><th scope="col">Quote</th></tr>
              </thead>
              <tbody>
                {([
                  ["Transaction fees", "transactionCents"],
                  ["Monthly and other fees", "otherCents"],
                  ["Total fees", "totalCents"],
                ] as const).map(([label, key]) => (
                  <tr key={key}>
                    <th scope="row">{label}</th>
                    <td>{formatCents(comparison.paid[key])}</td>
                    <td>
                      {formatCents(comparison.quoted[key])}
                      {key !== "totalCents" && (
                        <span className="iq-quote-change">{describeDifference(comparison.quoted[key] - comparison.paid[key])}</span>
                      )}
                    </td>
                  </tr>
                ))}
                <tr>
                  <th scope="row">Fees as a share of sales</th>
                  <td>{(100 * comparison.paid.totalCents / comparison.salesCents).toFixed(2)}%</td>
                  <td>{(100 * comparison.quoted.totalCents / comparison.salesCents).toFixed(2)}%</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="iq-hint">
            The quote includes {formatCents(comparison.quoteCharges.rateCents)} in fees based on sales and{" "}
            {formatCents(comparison.quoteCharges.perTransactionCents)} in fees based on the transaction count.
            {interchangePlus && ` It carries over ${formatCents(comparison.quoteCharges.passThroughCents)} in interchange and card network fees.`}
            {" "}The estimate rounds each charge on the monthly total.
          </p>
        </section>
      )}
    </section>
  );
}
