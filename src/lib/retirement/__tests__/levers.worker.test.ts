import { computeLevers, createDefaultPlan } from "..";
import "../levers.worker";

describe("the lever search worker", () => {
  it("answers with what computeLevers returns for the same message", () => {
    const reply = jest.spyOn(self, "postMessage").mockImplementation(() => undefined);
    const plan = createDefaultPlan();
    plan.assumptions.simulations = 100;

    self.onmessage?.(new MessageEvent("message", { data: [plan, 2026, 0.4] }));

    expect(reply).toHaveBeenCalledWith(computeLevers(plan, 2026, 0.4));
  });
});
