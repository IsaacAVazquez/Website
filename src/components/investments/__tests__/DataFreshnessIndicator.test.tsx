import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { DataFreshnessIndicator } from "../DataFreshnessIndicator";

// Stands in for the dashboard, which marks the refresh as running in the same
// press and clears it when the quotes land.
function RefreshHarness() {
  const [running, setRunning] = useState(false);
  const [hasAlert, setHasAlert] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  return (
    <>
      <DataFreshnessIndicator
        lastUpdated={lastUpdated}
        mode="live"
        isRefreshing={running}
        hasAlert={hasAlert}
        onRefresh={() => setRunning(true)}
      />
      <button onClick={() => setRunning(true)}>timer</button>
      <button
        onClick={() => {
          setRunning(false);
          setLastUpdated("2026-04-02T11:30:00.000Z");
        }}
      >
        land
      </button>
      <button
        onClick={() => {
          setRunning(false);
          setHasAlert(true);
        }}
      >
        fail
      </button>
    </>
  );
}

describe("DataFreshnessIndicator", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(Date.parse("2026-04-02T12:00:00.000Z"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("shows an explicit snapshot date for stale dataset timestamps", () => {
    render(
      <DataFreshnessIndicator
        lastUpdated="2026-03-07T08:09:58.760793+00:00"
        mode="dataset"
      />
    );

    expect(screen.getByText("Snapshot as of Mar 7, 2026")).toBeInTheDocument();
  });

  it("keeps relative freshness copy for recent live timestamps", () => {
    render(
      <DataFreshnessIndicator
        lastUpdated="2026-04-02T11:30:00.000Z"
        mode="live"
      />
    );

    expect(screen.getByText("Market quote 30m ago")).toBeInTheDocument();
  });

  it("says no live quotes when the live mode has no timestamp", () => {
    render(<DataFreshnessIndicator lastUpdated={null} mode="live" />);

    expect(screen.getByText("No live quotes")).toBeInTheDocument();
  });

  it("prints Refreshing for any refresh and reads out the ones the visitor pressed", () => {
    render(<RefreshHarness />);
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();

    fireEvent.click(screen.getByText("timer"));
    expect(screen.getByText("Refreshing")).toBeInTheDocument();
    expect(status).toBeEmptyDOMElement();
    fireEvent.click(screen.getByText("land"));
    expect(screen.queryByText("Refreshing")).not.toBeInTheDocument();
    expect(status).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole("button", { name: "Refresh data" }));
    expect(screen.getByText("Refreshing")).toBeInTheDocument();
    expect(status).toHaveTextContent("Refreshing.");
    fireEvent.click(screen.getByText("land"));
    expect(screen.queryByText("Refreshing")).not.toBeInTheDocument();
    expect(status).toHaveTextContent("Refresh finished.");
    // The same element throughout, so a screen reader hears its text change.
    expect(screen.getByRole("status")).toBe(status);

    fireEvent.click(screen.getByText("timer"));
    expect(status).toHaveTextContent("Refresh finished.");
  });

  it("leaves a refresh that ends in an alert to the alert", () => {
    render(<RefreshHarness />);
    const status = screen.getByRole("status");
    fireEvent.click(screen.getByRole("button", { name: "Refresh data" }));
    expect(status).toHaveTextContent("Refreshing.");
    fireEvent.click(screen.getByText("fail"));
    expect(status).toBeEmptyDOMElement();
  });

  it("uses an explicit date label for historical price timestamps", () => {
    render(
      <DataFreshnessIndicator
        lastUpdated="2026-02-27"
        mode="price"
      />
    );

    expect(screen.getByText("Price as of Feb 27, 2026")).toBeInTheDocument();
  });
});
