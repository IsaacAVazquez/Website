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

function renderPanel(from: string, to: string) {
  return render(
    <CommutePanel
      value={{ saved: [], from, to, direction: "" }}
      update={() => {}}
      selected={null}
      summary={summary}
      onSelect={() => {}}
      open
      onOpen={() => {}}
      memoryOnly={false}
    />,
  );
}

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
});
