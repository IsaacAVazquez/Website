import { render, screen } from "@testing-library/react";
import type { TransitSummary } from "@/types/bayAreaTransit";
import { CommutePanel } from "../CommutePanel";

const summary = {
  stations: [
    { id: "ashb", abbr: "ASHB", name: "Ashby" },
    { id: "balb", abbr: "BALB", name: "Balboa Park" },
  ],
  advisories: [],
  elevator: [],
} as unknown as TransitSummary;

function panel(from: string, to: string, saved: string[] = [], memoryOnly = false) {
  return (
    <CommutePanel
      value={{ saved, from, to, direction: "" }}
      update={() => {}}
      selected={null}
      summary={summary}
      onSelect={() => {}}
      open
      onOpen={() => {}}
      memoryOnly={memoryOnly}
    />
  );
}

const renderPanel = (from: string, to: string) => render(panel(from, to));

describe("CommutePanel", () => {
  it("says you're already there when both ends are the same station", () => {
    renderPanel("ashb", "ashb");
    expect(screen.getByText(/you're already there/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Reverse commute" })).toBeDisabled();
  });

  it("says nothing for two stations, or before either is chosen", () => {
    const two = renderPanel("ashb", "balb");
    expect(screen.queryByText(/already there/)).not.toBeInTheDocument();
    two.unmount();

    renderPanel("", "");
    expect(screen.queryByText(/already there/)).not.toBeInTheDocument();
  });

  it("stops saying the stations are saved when the browser refuses to save them", () => {
    const { rerender } = render(panel("", "", ["ashb"]));
    expect(screen.getByText("Saved in this browser. Choose a station to open its board.")).toBeVisible();
    // The status element is there before its text, so a screen reader hears the change.
    const [status] = screen.getAllByRole("status");
    expect(status).toBeEmptyDOMElement();

    rerender(panel("", "", ["ashb"], true));
    expect(status).toHaveTextContent("Browser storage is unavailable. These preferences only last in this tab.");
    expect(screen.getByText("Choose a station to open its board.")).toBeVisible();
    expect(screen.queryByText(/Saved in this browser/)).not.toBeInTheDocument();
  });
});
