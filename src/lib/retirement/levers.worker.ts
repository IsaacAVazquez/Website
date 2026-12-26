import { computeLevers } from "./levers";

// The lever search off the main thread, for useRetirementPlan. A message is
// computeLevers' own arguments, and the reply is what it returns.
self.onmessage = (event: MessageEvent<Parameters<typeof computeLevers>>) => {
  self.postMessage(computeLevers(...event.data));
};
