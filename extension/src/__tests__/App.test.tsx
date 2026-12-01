import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { FantasyCompanionDraftState, FantasyDraftSyncResult } from "@/lib/fantasyCompanion";

import { App, describeDraftSync } from "../App";

const SETUP_KEY = "fantasy-companion-setup-v2";

function savedSetup(): { teams: number; rounds: number; contestId: string } {
  return JSON.parse(window.localStorage.getItem(SETUP_KEY) ?? "null");
}

describe("companion setup", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("sizes an Underdog room from the contest card, not a fixed 12 by 18", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: /Underdog best ball/ }));
    await user.click(screen.getByRole("button", { name: /6-Man/ }));
    await waitFor(() =>
      expect(savedSetup()).toMatchObject({ contestId: "six-man", teams: 6, rounds: 18 })
    );

    await user.click(screen.getByRole("button", { name: /Superflex/ }));
    await waitFor(() =>
      expect(savedSetup()).toMatchObject({ contestId: "superflex", teams: 12, rounds: 20 })
    );
  });
});

describe("describeDraftSync", () => {
  const state = { picks: [{}, {}, {}] } as unknown as FantasyCompanionDraftState;

  it("announces recorded picks with the pick the room is synced through", () => {
    const result: FantasyDraftSyncResult = { status: "updated", state, added: 2 };
    expect(describeDraftSync(result, 3)).toEqual({
      status: { phase: "synced", message: "2 provider picks recorded. The room is synced through pick 3." },
      announcement: "2 provider picks recorded. The room is synced through pick 3.",
    });
    expect(describeDraftSync({ ...result, added: 1 }, 3)?.status.message).toBe(
      "1 provider pick recorded. The room is synced through pick 3."
    );
  });

  it("reports an unchanged log quietly, by the provider's pick count", () => {
    const result: FantasyDraftSyncResult = { status: "unchanged", state, added: 0 };
    expect(describeDraftSync(result, 7)).toEqual({
      status: { phase: "synced", message: "Synced through provider pick 7." },
    });
    expect(describeDraftSync(result, 0)).toEqual({
      status: { phase: "synced", message: "Connected and waiting for the first pick." },
    });
  });

  it("waits when the provider is behind and pauses with the reason on a conflict", () => {
    expect(describeDraftSync({ status: "behind", state, added: 0 }, 1)).toEqual({
      status: {
        phase: "waiting",
        message: "The provider log is behind the companion, so no picks were removed.",
      },
    });
    const conflict: FantasyDraftSyncResult = {
      status: "conflict", state, added: 0, pickNumber: 4, reason: "Pick 4 does not match.",
    };
    expect(describeDraftSync(conflict, 4)).toEqual({
      status: { phase: "paused", message: "Pick 4 does not match." },
      announcement: "Automatic pick sync paused. Pick 4 does not match.",
    });
  });
});
