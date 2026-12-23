import {
  detectAutoDraftProvider,
  isCandidateEligible,
  normalizeAutoDraftName,
  pageSaysUserIsOnClock,
  rowMatchesCandidate,
  startAutoDraftController as startController,
  type AutoDraftStatus,
} from "../autodraft-controller";

const ROOM_URLS = {
  espn: "https://fantasy.espn.com/football/draft?leagueId=1&seasonId=2026",
  sleeper: "https://sleeper.com/draft/nfl/111111111111",
};

// DOM fixtures run at localhost, so supply the provider URL separately.
function startAutoDraftController(
  provider: "espn" | "sleeper",
  publish: Parameters<typeof startController>[1],
  options: Parameters<typeof startController>[2] = {},
) {
  const controller = startController(provider, publish, {
    getHref: () => ROOM_URLS[provider], ...options,
  });
  return {
    ...controller,
    handleCommand: (command: Parameters<typeof controller.handleCommand>[0]) =>
      controller.handleCommand({ teams: 12, userTeam: 1, draftOrder: "snake", ...command, roomUrl: command.roomUrl ?? ROOM_URLS[provider] }),
  };
}


describe("autodraft controller", () => {
  it("detects the two supported provider hosts", () => {
    expect(detectAutoDraftProvider("fantasy.espn.com")).toBe("espn");
    expect(detectAutoDraftProvider("sleeper.com")).toBe("sleeper");
    expect(detectAutoDraftProvider("api.sleeper.app")).toBeNull();
  });

  it("normalizes punctuation, accents, and suffixes for exact player matching", () => {
    expect(normalizeAutoDraftName("Brian Thomas Jr.")).toBe("brian thomas");
    expect(normalizeAutoDraftName("Amon-Ra St. Brown")).toBe(
      "amon ra st brown"
    );
  });

  it("requires explicit user-turn language", () => {
    expect(pageSaysUserIsOnClock("You are on the clock")).toBe(true);
    expect(pageSaysUserIsOnClock("It's your turn to pick")).toBe(true);
    expect(pageSaysUserIsOnClock("Team 4 is on the clock")).toBe(false);
    expect(pageSaysUserIsOnClock("Your picks and roster")).toBe(false);
  });

  describe("armed controller", () => {
    const visibleRect = {
      x: 0,
      y: 0,
      width: 240,
      height: 40,
      top: 0,
      right: 240,
      bottom: 40,
      left: 0,
      toJSON: () => ({}),
    };

    beforeEach(() => {
      jest.useFakeTimers();
      jest
        .spyOn(HTMLElement.prototype, "getBoundingClientRect")
        .mockReturnValue(visibleRect);
      document.body.innerHTML = `
        <p>You are on the clock</p>
        <input type="search" aria-label="Search players" />
        <div role="row">
          <span>Amon-Ra St. Brown</span>
          <span>DET WR</span>
          <button type="button" aria-label="Draft Amon-Ra St. Brown">Draft</button>
        </div>
      `;
    });

    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
      document.body.innerHTML = "";
    });

    it("reports a dry-run candidate without clicking the provider", async () => {
      const statuses: AutoDraftStatus[] = [];
      const button = document.querySelector("button") as HTMLButtonElement;
      const click = jest.spyOn(button, "click");
      const controller = startAutoDraftController("espn", (status) =>
        statuses.push(status)
      );

      await controller.handleCommand({
        type: "FANTASY_AUTODRAFT_ARM",
        provider: "espn",
        live: false,
        pickDelayMs: 1000,
        queue: [
          {
            name: "Amon-Ra St. Brown",
            team: "DET",
            position: "WR",
            rank: 1,
          },
        ],
      });
      await jest.advanceTimersByTimeAsync(5000);

      expect(click).not.toHaveBeenCalled();
      expect(statuses.at(-1)).toMatchObject({
        phase: "dry-run",
        candidate: { name: "Amon-Ra St. Brown" },
      });
      controller.stop();
    });

    it("submits one live pick and does not act twice on the same turn", async () => {
      const statuses: AutoDraftStatus[] = [];
      const button = document.querySelector("button") as HTMLButtonElement;
      const click = jest.spyOn(button, "click");
      const controller = startAutoDraftController("sleeper", (status) =>
        statuses.push(status)
      );

      await controller.handleCommand({
        type: "FANTASY_AUTODRAFT_ARM",
        provider: "sleeper",
        live: true,
        pickDelayMs: 1000,
        queue: [
          {
            name: "Amon-Ra St. Brown",
            team: "DET",
            position: "WR",
            rank: 1,
          },
        ],
      });
      await jest.advanceTimersByTimeAsync(8000);

      expect(click).toHaveBeenCalledTimes(1);
      expect(statuses).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ phase: "submitted" }),
        ])
      );
      controller.stop();
    });
  });
});

describe("autodraft eligibility", () => {
  const limits = [{ position: "QB", maximum: 2 }];
  const rules = [
    { round: 14, position: "DST" },
    { round: 15, position: "K" },
  ];
  const qb = { name: "A", team: "X", position: "QB", rank: 1 };
  const kicker = { name: "B", team: "X", position: "K", rank: 2 };
  const wr = { name: "C", team: "X", position: "WR", rank: 3 };

  it("caps a position by the controller's own picks", () => {
    expect(isCandidateEligible(qb, 3, [], limits, rules)).toBe(true);
    expect(isCandidateEligible(qb, 3, [qb, qb], limits, rules)).toBe(false);
  });

  it("holds K and DST for their rounds and blocks everyone else there", () => {
    expect(isCandidateEligible(kicker, 3, [], limits, rules)).toBe(false);
    expect(isCandidateEligible(kicker, 15, [], limits, rules)).toBe(true);
    expect(isCandidateEligible(kicker, 15, [kicker], limits, rules)).toBe(false);
    expect(isCandidateEligible(wr, 15, [], limits, rules)).toBe(false);
    expect(isCandidateEligible(wr, 15, [kicker, { position: "DST" }], limits, rules)).toBe(true);
    // The kicker came early and the DST round passed without one, so the DST still comes first.
    expect(isCandidateEligible(wr, 15, [kicker], limits, rules)).toBe(false);
    expect(isCandidateEligible(wr, 3, [], limits, rules)).toBe(true);
  });

  it("requires name, team, and position as whole words and accepts defense nicknames", () => {
    const wrCandidate = { name: "Amon-Ra St. Brown", team: "DET", position: "WR", rank: 1 };
    expect(rowMatchesCandidate("amon ra st brown det wr draft", wrCandidate)).toBe(true);
    expect(rowMatchesCandidate("amon ra st brown detroit wr", wrCandidate)).toBe(false);
    const dst = { name: "Houston Texans", team: "HOU", position: "DST", rank: 2 };
    expect(rowMatchesCandidate("texans d st hou draft", dst)).toBe(true);
    expect(rowMatchesCandidate("pick 4 03 texans hou", dst)).toBe(false);
  });
});

describe("autodraft page matching", () => {
  const visibleRect = {
    x: 0, y: 0, width: 240, height: 40, top: 0, right: 240, bottom: 40, left: 0, toJSON: () => ({}),
  };
  const queue = [{ name: "Amon-Ra St. Brown", team: "DET", position: "WR", rank: 1 }];

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(visibleRect);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.body.innerHTML = "";
  });

  async function runLive(): Promise<AutoDraftStatus[]> {
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("espn", (status) => statuses.push(status));
    await controller.handleCommand({
      type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue,
    });
    await jest.advanceTimersByTimeAsync(8000);
    controller.stop();
    return statuses;
  }

  it("never clicks a pick-log entry for a drafted player", async () => {
    document.body.innerHTML = `
      <p>You are on the clock</p>
      <ul><li aria-label="Pick 4.03 Amon-Ra St. Brown DET WR"><span>Amon-Ra St. Brown</span><span>DET WR</span></li></ul>
    `;
    const click = jest.spyOn(HTMLElement.prototype, "click");
    const statuses = await runLive();
    expect(click).not.toHaveBeenCalled();
    expect(statuses.at(-1)).toMatchObject({ phase: "error" });
  });

  it("stops the turn when two rows both offer a draft button for the player", async () => {
    document.body.innerHTML = `
      <p>You are on the clock</p>
      <div role="row"><span>Amon-Ra St. Brown</span><span>DET WR</span><button>Draft</button></div>
      <div role="row"><span>Amon-Ra St. Brown</span><span>DET WR</span><button>Draft</button></div>
    `;
    const click = jest.spyOn(HTMLElement.prototype, "click");
    const statuses = await runLive();
    expect(click).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.message).toMatch(/more than one draft control/);
  });

  it("ignores a wrapper row and clicks only the player's own button", async () => {
    document.body.innerHTML = `
      <p>You are on the clock</p>
      <ul>
        <li><span>Jahmyr Gibbs</span><span>DET RB</span><button id="gibbs">Draft</button></li>
        <li><span>Amon-Ra St. Brown</span><span>DET WR</span><button id="amon">Draft</button></li>
      </ul>
    `;
    const gibbs = jest.spyOn(document.getElementById("gibbs") as HTMLElement, "click");
    const amon = jest.spyOn(document.getElementById("amon") as HTMLElement, "click");
    await runLive();
    expect(gibbs).not.toHaveBeenCalled();
    expect(amon).toHaveBeenCalledTimes(1);
  });

  it("does not turn a dry run into a live click when armed live mid-search", async () => {
    document.body.innerHTML = `
      <p>You are on the clock</p>
      <input type="search" aria-label="Search players" />
      <div role="row"><span>Amon-Ra St. Brown</span><span>DET WR</span><button>Draft</button></div>
    `;
    const click = jest.spyOn(HTMLElement.prototype, "click");
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("espn", (status) => statuses.push(status));
    await controller.handleCommand({
      type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: false, pickDelayMs: 1000, queue,
    });
    // Ticks run every 900ms; the third tick (2700ms) clears the delay and
    // starts the search, which settles for 250ms before reading rows.
    await jest.advanceTimersByTimeAsync(2800);
    expect(statuses.at(-1)?.phase).toBe("searching");
    await controller.handleCommand({
      type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue,
    });
    await jest.advanceTimersByTimeAsync(400);
    expect(click).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.phase).toBe("armed");
    controller.stop();
  });

  it("does not confirm a pick after Stop during the confirmation delay", async () => {
    document.body.innerHTML = `
      <p>You are on the clock</p>
      <div role="row"><span>Amon-Ra St. Brown</span><span>DET WR</span><button>Draft</button></div>
    `;
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("espn", status => statuses.push(status));
    const confirm = jest.fn();
    document.querySelector("button")!.addEventListener("click", () => {
      const dialog = document.createElement("div");
      dialog.setAttribute("role", "dialog");
      dialog.innerHTML = "<button>Confirm</button>";
      dialog.querySelector("button")!.addEventListener("click", confirm);
      document.body.append(dialog);
      void controller.handleCommand({ type: "FANTASY_AUTODRAFT_DISARM", provider: "espn" });
    });
    await controller.handleCommand({
      type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue,
    });
    await jest.advanceTimersByTimeAsync(5000);
    expect(confirm).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.phase).toBe("stopped");
    expect(statuses.some(status => status.phase === "submitted")).toBe(false);
    controller.stop();
  });

  it("searches for an unmounted preferred player before drafting a visible fallback", async () => {
    document.body.innerHTML = `
      <p>You are on the clock</p>
      <input type="search" />
      <div id="results"><div role="row"><span>Fallback Player</span><span>KC WR</span><button>Draft</button></div></div>
    `;
    const input = document.querySelector("input")!;
    const fallback = jest.spyOn(document.querySelector("button")!, "click");
    const preferred = jest.fn();
    input.addEventListener("input", () => {
      if (input.value !== queue[0].name) return;
      document.getElementById("results")!.innerHTML = '<div role="row"><span>Amon-Ra St. Brown</span><span>DET WR</span><button>Draft</button></div>';
      document.querySelector("button")!.addEventListener("click", preferred);
    });
    const controller = startAutoDraftController("espn", () => {});
    await controller.handleCommand({
      type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000,
      queue: [...queue, { name: "Fallback Player", team: "KC", position: "WR", rank: 2 }],
    });
    await jest.advanceTimersByTimeAsync(5000);
    expect(preferred).toHaveBeenCalledTimes(1);
    expect(fallback).not.toHaveBeenCalled();
    controller.stop();
  });

  it("disarms after same-document navigation to another provider draft", async () => {
    let href = ROOM_URLS.sleeper;
    document.body.innerHTML = '<p>Waiting for your turn</p>';
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("sleeper", status => statuses.push(status), {getHref: () => href});
    await controller.handleCommand({type: "FANTASY_AUTODRAFT_ARM", provider: "sleeper", live: true, pickDelayMs: 1000, queue});
    href = "https://sleeper.com/draft/nfl/222222222222";
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const click = jest.spyOn(HTMLElement.prototype, "click");
    await jest.advanceTimersByTimeAsync(5000);
    expect(click).not.toHaveBeenCalled();
    expect(statuses.at(-1)).toMatchObject({phase: "stopped", armed: false});
    controller.stop();
  });

  it("rechecks room identity after the search delay", async () => {
    let href = ROOM_URLS.espn;
    document.body.innerHTML = '<p>You are on the clock</p> <input type="search" /> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const click = jest.spyOn(HTMLElement.prototype, "click");
    const controller = startAutoDraftController("espn", () => {}, {getHref: () => href});
    await controller.handleCommand({type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue});
    await jest.advanceTimersByTimeAsync(2800);
    href = ROOM_URLS.espn.replace("leagueId=1", "leagueId=2");
    await jest.advanceTimersByTimeAsync(1000);
    expect(click).not.toHaveBeenCalled();
    controller.stop();
  });

  it.each(["another room", "lost turn"])("does not confirm after %s during the confirmation delay", async reason => {
    let href = ROOM_URLS.espn;
    document.body.innerHTML = '<p id="clock">You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const confirm = jest.fn();
    document.querySelector("button")!.addEventListener("click", () => {
      document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><span>Amon-Ra St. Brown DET WR</span><button>Confirm</button></div>');
      document.querySelector("[role=dialog] button")!.addEventListener("click", confirm);
      if (reason === "another room") href = ROOM_URLS.espn.replace("leagueId=1", "leagueId=2");
      else document.getElementById("clock")!.textContent = "Team 2 is on the clock";
    });
    const controller = startAutoDraftController("espn", () => {}, {getHref: () => href});
    await controller.handleCommand({type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue});
    await jest.advanceTimersByTimeAsync(5000);
    expect(confirm).not.toHaveBeenCalled();
    controller.stop();
  });

  it.each([
    '<span>Different Player BUF RB</span><button>Confirm</button>',
    '<span>Amon-Ra St. Brown DET WR</span><button>Confirm</button><button>Draft</button>',
    '<span>Amon-Ra St. Brown DET WR</span><button>Cancel draft</button>',
  ])("rejects an uncertain confirmation dialog (%s)", async dialog => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const confirmationClick = jest.fn();
    document.querySelector("button")!.addEventListener("click", () => {
      document.body.insertAdjacentHTML("beforeend", `<div role="dialog">${dialog}</div>`);
      document.querySelectorAll("[role=dialog] button").forEach(button => button.addEventListener("click", confirmationClick));
    });
    const statuses = await runLive();
    expect(confirmationClick).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.phase).toBe("error");
  });

  it("confirms exactly one matching candidate dialog", async () => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const confirm = jest.fn();
    document.querySelector("button")!.addEventListener("click", () => {
      document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><span>Amon-Ra St. Brown DET WR</span><button>Cancel</button><button>Confirm</button></div>');
      document.querySelectorAll("[role=dialog] button")[1].addEventListener("click", confirm);
    });
    const statuses = await runLive();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)?.phase).toBe("submitted");
  });

  it("rejects multiple dialogs even when one matches the selected player", async () => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const confirm = jest.fn();
    document.querySelector("button")!.addEventListener("click", () => {
      document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><span>Amon-Ra St. Brown DET WR</span><button>Confirm</button></div><div role="dialog"><span>Unrelated action</span><button>Confirm</button></div>');
      document.querySelectorAll("[role=dialog] button").forEach(button => button.addEventListener("click", confirm));
    });
    const statuses = await runLive();
    expect(confirm).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.phase).toBe("error");
  });

  it("rechecks the player when scrolling changes the draft row", async () => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const button = document.querySelector("button")!;
    button.scrollIntoView = () => { document.querySelector("[role=row] span")!.textContent = "Different Player BUF RB"; };
    const click = jest.spyOn(button, "click");
    const statuses = await runLive();
    expect(click).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.phase).toBe("error");
  });

  it("does not draft behind a dialog that opens while the provider log read is pending", async () => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const button = document.querySelector("button")!;
    const click = jest.spyOn(button, "click");
    const base = {type: "FANTASY_DRAFT_SYNC" as const, provider: "espn" as const, observedAt: "2026-10-02T12:00:00Z", roomUrl: ROOM_URLS.espn, readSucceeded: true, picks: []};
    let resolveRequest!: (value: typeof base) => void;
    const readPicks = jest.fn(() => new Promise<typeof base>(resolve => { resolveRequest = resolve; }));
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("espn", status => statuses.push(status), {readPicks});
    await controller.handleCommand({type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue});
    await jest.advanceTimersByTimeAsync(3000);
    expect(readPicks).toHaveBeenCalledTimes(1);
    document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><span>Unrelated manual action</span><button>Confirm</button></div>');
    resolveRequest(base);
    await jest.advanceTimersByTimeAsync(1000);
    expect(click).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.phase).toBe("error");
    controller.stop();
  });

  it("does not draft behind a dialog that opens while scrolling the draft button", async () => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const button = document.querySelector("button")!;
    button.scrollIntoView = () => {
      document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><span>Unrelated manual action</span><button>Confirm</button></div>');
    };
    const click = jest.spyOn(button, "click");
    const statuses = await runLive();
    expect(click).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.phase).toBe("error");
  });

  it("keeps a direct no-dialog pick working when submission immediately ends the turn", async () => {
    document.body.innerHTML = '<p id="clock">You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const click = jest.spyOn(document.querySelector("button")!, "click");
    document.querySelector("button")!.addEventListener("click", () => {
      document.getElementById("clock")!.textContent = "Team 2 is on the clock";
    });
    const statuses = await runLive();
    expect(click).toHaveBeenCalledTimes(1);
    expect(statuses.some(status => status.phase === "submitted")).toBe(true);
  });

  it("claims confirmation only after a new provider pick matches the submitted player", async () => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const base = {type: "FANTASY_DRAFT_SYNC" as const, provider: "espn" as const, observedAt: "2026-10-02T12:00:00Z", roomUrl: ROOM_URLS.espn, readSucceeded: true};
    const readPicks = jest.fn().mockResolvedValueOnce({...base, picks: []}).mockResolvedValueOnce({...base, picks: []}).mockResolvedValue({...base,
      picks: [{pickNumber: 1, name: "Amon-Ra St. Brown", team: "DET", position: "WR"}]});
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("espn", status => statuses.push(status), {
      readPicks,
    });
    await controller.handleCommand({type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue});
    await jest.advanceTimersByTimeAsync(3200);
    expect(statuses.at(-1)?.phase).toBe("submitted");
    await jest.advanceTimersByTimeAsync(1500);
    expect(statuses.at(-1)?.phase).toBe("confirmed");
    expect(readPicks).toHaveBeenCalledTimes(3);
    controller.stop();
  });

  it("does not claim a submitted click is a pick when the provider log never records it", async () => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const base = {type: "FANTASY_DRAFT_SYNC" as const, provider: "espn" as const, observedAt: "2026-10-02T12:00:00Z", roomUrl: ROOM_URLS.espn, picks: [], readSucceeded: true};
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("espn", status => statuses.push(status), {
      readPicks: async () => base,
    });
    await controller.handleCommand({type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue});
    await jest.advanceTimersByTimeAsync(8000);
    expect(statuses.at(-1)?.phase).toBe("submitted");
    expect(statuses.some(status => status.phase === "confirmed")).toBe(false);
    controller.stop();
  });

  it.each(["failed baseline", "another slot", "later pick", "missing slot"])("does not count an unverified pick with %s", async reason => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const base = {type: "FANTASY_DRAFT_SYNC" as const, provider: "espn" as const, observedAt: "2026-10-02T12:00:00Z", roomUrl: ROOM_URLS.espn, readSucceeded: true};
    const laterPicks = reason === "later pick"
      ? [{pickNumber: 1, name: "Different Player", team: "BUF", position: "RB"}, {pickNumber: 2, name: "Amon-Ra St. Brown", team: "DET", position: "WR"}]
      : [{pickNumber: 1, name: "Amon-Ra St. Brown", team: "DET", position: "WR"}];
    const click = jest.spyOn(document.querySelector("button")!, "click");
    const readPicks = jest.fn().mockResolvedValueOnce({...base, readSucceeded: reason !== "failed baseline", picks: []}).mockResolvedValue({...base, picks: laterPicks});
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("espn", status => statuses.push(status), {readPicks});
    await controller.handleCommand({type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue,
      userTeam: reason === "missing slot" ? undefined : reason === "another slot" ? 2 : 1});
    await jest.advanceTimersByTimeAsync(8000);
    // The log puts the pick in another slot, so that room is never clicked.
    expect(click).toHaveBeenCalledTimes(reason === "another slot" ? 0 : 1);
    expect(statuses.some(status => status.phase === "submitted")).toBe(reason !== "another slot");
    expect(statuses.some(status => status.phase === "confirmed")).toBe(false);
    controller.stop();
  });

  it("rejects a stale mounted player already recorded in the fresh pre-click log", async () => {
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const click = jest.spyOn(document.querySelector("button")!, "click");
    const readPicks = jest.fn().mockResolvedValue({type: "FANTASY_DRAFT_SYNC", provider: "espn", roomUrl: ROOM_URLS.espn, readSucceeded: true,
      picks: [{pickNumber: 1, name: "Amon Ra St. Brown", team: "DET", position: "WR"}]});
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("espn", status => statuses.push(status), {readPicks});
    await controller.handleCommand({type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue, userTeam: 2});
    await jest.advanceTimersByTimeAsync(5000);
    expect(click).not.toHaveBeenCalled();
    expect(statuses.at(-1)?.message).toMatch(/already records the selected player/);
    controller.stop();
  });

  it("disarms while a provider log request is still pending after room navigation", async () => {
    let href = ROOM_URLS.espn;
    document.body.innerHTML = '<p>You are on the clock</p> <div role="row"><span>Amon-Ra St. Brown DET WR</span><button>Draft</button></div>';
    const base = {type: "FANTASY_DRAFT_SYNC" as const, provider: "espn" as const, observedAt: "2026-10-02T12:00:00Z", roomUrl: ROOM_URLS.espn, picks: [], readSucceeded: true};
    let resolveRequest!: (value: typeof base) => void;
    const readPicks = jest.fn(() => new Promise<typeof base>(resolve => { resolveRequest = resolve; }));
    const statuses: AutoDraftStatus[] = [];
    const controller = startAutoDraftController("espn", status => statuses.push(status), {
      getHref: () => href, readPicks,
    });
    await controller.handleCommand({type: "FANTASY_AUTODRAFT_ARM", provider: "espn", live: true, pickDelayMs: 1000, queue});
    await jest.advanceTimersByTimeAsync(3200);
    expect(readPicks).toHaveBeenCalledTimes(1);
    href = ROOM_URLS.espn.replace("leagueId=1", "leagueId=2");
    await jest.advanceTimersByTimeAsync(900);
    expect(statuses.at(-1)).toMatchObject({phase: "stopped", armed: false});
    resolveRequest(base);
    await jest.advanceTimersByTimeAsync(100);
    expect(statuses.some(status => status.phase === "confirmed")).toBe(false);
    controller.stop();
  });
});

describe("autodraft against text other league members write", () => {
  const visibleRect = {
    x: 0, y: 0, width: 240, height: 40, top: 0, right: 240, bottom: 40, left: 0, toJSON: () => ({}),
  };
  const receiver = { name: "Amon-Ra St. Brown", team: "DET", position: "WR", rank: 1 };
  const kicker = { name: "Jake Bates", team: "DET", position: "K", rank: 2 };
  const RECEIVER_ROW = '<div role="row"><span>Amon-Ra St. Brown DET WR</span><button id="receiver">Draft</button></div>';
  const KICKER_ROW = '<div role="row"><span>Jake Bates DET K</span><button id="kicker">Draft</button></div>';

  let made: number;
  let extraPicks: number[];
  let logUp: boolean;
  let readPicks: jest.Mock;
  let statuses: AutoDraftStatus[];
  let clicks: string[];
  let controller: ReturnType<typeof startAutoDraftController>;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(visibleRect);
    made = 0;
    extraPicks = [];
    logUp = true;
    statuses = [];
    clicks = [];
    document.onclick = (event) => clicks.push((event.target as HTMLElement).id);
    readPicks = jest.fn(async () => ({
      type: "FANTASY_DRAFT_SYNC", provider: "sleeper", observedAt: "2026-10-02T12:00:00Z",
      roomUrl: ROOM_URLS.sleeper, readSucceeded: logUp,
      picks: logUp
        ? [...Array.from({ length: made }, (_, index) => index + 1), ...extraPicks]
            .map((pickNumber) => ({ pickNumber, name: `Other Player ${pickNumber}`, team: "BUF", position: "RB" }))
        : [],
    }));
    controller = startAutoDraftController("sleeper", (status) => statuses.push(status), { readPicks });
  });

  afterEach(() => {
    controller.stop();
    document.onclick = null;
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.body.innerHTML = "";
  });

  const arm = (overrides: Partial<Parameters<typeof controller.handleCommand>[0]> = {}) =>
    controller.handleCommand({
      type: "FANTASY_AUTODRAFT_ARM", provider: "sleeper", live: true, pickDelayMs: 2500, queue: [receiver, kicker],
      rounds: 15, teams: 10, userTeam: 3, positionLimits: [{ position: "WR", maximum: 5 }],
      roundRules: [{ round: 15, position: "K" }], ...overrides,
    });

  it.each(["<li>lol the draft is over</li>", "<h3>Draft Complete</h3>"])(
    "stays armed and takes the real turn while the page shows %s", async (text) => {
      made = 1;
      document.body.innerHTML = `${text} <p id="clock">Team 2 is on the clock</p> ${RECEIVER_ROW}`;
      await arm();
      await jest.advanceTimersByTimeAsync(20_000);
      expect(statuses.at(-1)).toMatchObject({ phase: "waiting", armed: true });
      expect(readPicks.mock.calls.length).toBeLessThanOrEqual(2);

      made = 2;
      document.getElementById("clock")!.textContent = "You are on the clock";
      await jest.advanceTimersByTimeAsync(6000);
      expect(clicks).toEqual(["receiver"]);
    });

  it("disarms once the log holds every pick", async () => {
    made = 150;
    document.body.innerHTML = "<p>Draft complete</p>";
    await arm();
    await jest.advanceTimersByTimeAsync(1000);
    expect(statuses.at(-1)).toMatchObject({ phase: "stopped", armed: false });
  });

  it("does not disarm on the page's word when the log is down", async () => {
    logUp = false;
    document.body.innerHTML = "<p>Draft complete</p>";
    await arm();
    await jest.advanceTimersByTimeAsync(12_000);
    expect(statuses.at(-1)).toMatchObject({ phase: "waiting", armed: true });
    expect(statuses.at(-1)?.message).toMatch(/cannot confirm/);
  });

  it("holds through a chat line about the clock, then takes the real turn", async () => {
    made = 1;
    document.body.innerHTML = `<input type="search" /><li>you are on the clock</li> ${RECEIVER_ROW.replace("<button", "<button disabled")}`;
    await arm({ queue: [receiver, { name: "Puka Nacua", team: "LAR", position: "WR", rank: 2 }] });
    await jest.advanceTimersByTimeAsync(30_000);
    expect(clicks).toEqual([]);
    expect(statuses.at(-1)?.message).toMatch(/puts pick 2 in another draft slot/);
    expect(statuses.some((status) => status.phase === "searching")).toBe(false);
    expect(readPicks.mock.calls.length).toBeLessThanOrEqual(12);

    made = 2;
    document.querySelector("button")!.disabled = false;
    await jest.advanceTimersByTimeAsync(10_000);
    expect(clicks).toEqual(["receiver"]);

    // The line never leaves the page. Picks 4 to 17 belong to other slots and 18 is the next real turn.
    document.querySelector("[role=row]")!.outerHTML =
      `${RECEIVER_ROW.replace("<button", "<button disabled")}<div role="row"><span>Puka Nacua LAR WR</span><button id="second">Draft</button></div>`;
    made = 16;
    await jest.advanceTimersByTimeAsync(10_000);
    expect(clicks).toEqual(["receiver"]);
    made = 17;
    await jest.advanceTimersByTimeAsync(10_000);
    expect(clicks).toEqual(["receiver", "second"]);
  });

  it("takes a second turn without the page text ever changing", async () => {
    document.body.innerHTML = `<li>you are on the clock</li> ${RECEIVER_ROW}`;
    made = 2;
    await arm();
    await jest.advanceTimersByTimeAsync(5000);
    expect(clicks).toEqual(["receiver"]);
    made = 17;
    // The log never names the clicked player, so the second turn also waits out PICK_SETTLE_MS.
    await jest.advanceTimersByTimeAsync(16_000);
    expect(clicks).toEqual(["receiver", "receiver"]);
  });

  it.each([true, false])("ignores a team named Round 15 in round one (log readable: %s)", async (up) => {
    logUp = up;
    made = 2;
    document.body.innerHTML = `<h3>Round 15</h3> <p>You are on the clock</p> ${KICKER_ROW}${RECEIVER_ROW}`;
    await arm();
    await jest.advanceTimersByTimeAsync(8000);
    expect(clicks).toEqual(["receiver"]);
  });

  it("takes the round from the log, with keepers already in later picks", async () => {
    made = 142;
    extraPicks = [149];
    document.body.innerHTML = `<h3>Round 1</h3> <p>You are on the clock</p> ${RECEIVER_ROW}${KICKER_ROW}`;
    await arm();
    await jest.advanceTimersByTimeAsync(8000);
    expect(clicks).toEqual(["kicker"]);
  });

  it("keeps trying through a false prompt while the log is down, and clicks once on the real turn", async () => {
    logUp = false;
    document.body.innerHTML = `<li>you are on the clock</li> ${RECEIVER_ROW.replace("<button", "<button disabled")}`;
    await arm();
    await jest.advanceTimersByTimeAsync(15_000);
    expect(clicks).toEqual([]);
    expect(statuses.at(-1)?.armed).toBe(true);
    document.querySelector("button")!.disabled = false;
    await jest.advanceTimersByTimeAsync(15_000);
    expect(clicks).toEqual(["receiver"]);
  });

  it("does not let one failed read turn a chat line into a turn", async () => {
    made = 1;
    document.body.innerHTML = `<li>you are on the clock</li> ${RECEIVER_ROW}`;
    await arm();
    await jest.advanceTimersByTimeAsync(4000);
    const readsBefore = readPicks.mock.calls.length;
    logUp = false;
    while (readPicks.mock.calls.length === readsBefore) await jest.advanceTimersByTimeAsync(100);
    logUp = true;
    await jest.advanceTimersByTimeAsync(10_000);
    expect(clicks).toEqual([]);
  });

  it("releases a blind submission once the log records it", async () => {
    logUp = false;
    document.body.innerHTML = `<li>you are on the clock</li> ${RECEIVER_ROW}`;
    await arm();
    await jest.advanceTimersByTimeAsync(5000);
    expect(clicks).toEqual(["receiver"]);
    // Still pick 3 when the log returns, so the same turn is not acted on twice.
    logUp = true;
    made = 2;
    await jest.advanceTimersByTimeAsync(10_000);
    expect(clicks).toEqual(["receiver"]);
    made = 17;
    await jest.advanceTimersByTimeAsync(12_000);
    expect(clicks).toEqual(["receiver", "receiver"]);
  });
});

describe("autodraft in a full room", () => {
  const visibleRect = {
    x: 0, y: 0, width: 240, height: 40, top: 0, right: 240, bottom: 40, left: 0, toJSON: () => ({}),
  };
  type Entry = { name: string; team: string; position: string; rank: number };
  const CHAT = "<li>you are on the clock</li>";
  const receivers: Entry[] = Array.from({ length: 180 }, (_, index) => ({
    name: `First${index + 1} Last${index + 1}`, team: "DET", position: "WR", rank: index + 1,
  }));

  let queue: Entry[];
  let gone: Set<string>;
  let open: boolean;
  let log: { pickNumber: number; name: string; team?: string; position?: string }[] | null;
  let clicks: string[];
  let offTurnButton: string;
  let listGone: boolean;
  let extraButton: string;
  let controller: ReturnType<typeof startAutoDraftController>;

  /** Lists the five best remaining players that match the search box, like a mounted player list. */
  function render(): void {
    const query = document.querySelector("input")!.value.toLowerCase();
    document.getElementById("rows")!.innerHTML = queue
      .filter((entry) => (listGone || !gone.has(entry.name)) && entry.name.toLowerCase().includes(query))
      .slice(0, 5)
      .map((entry) => `<div role="row" data-name="${entry.name}"><span>${entry.name} ${entry.team} ${entry.position}</span>${extraButton}${gone.has(entry.name) ? "<button disabled>Draft</button>" : open ? "<button>Draft</button>" : offTurnButton}</div>`)
      .join(" ");
  }

  function setTurn(next: boolean, text = CHAT): void {
    open = next;
    document.getElementById("text")!.innerHTML = `${text} `;
    render();
  }

  const others = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, index) => ({ pickNumber: from + index, name: `Other ${from + index}`, team: "BUF", position: "RB" }));

  async function start(
    command: Partial<Parameters<typeof controller.handleCommand>[0]> = {}
  ): Promise<void> {
    document.body.innerHTML = '<div id="text"></div> <input type="search" /> <div id="rows"></div>';
    document.querySelector("input")!.addEventListener("input", render);
    document.onclick = (event) => {
      const name = (event.target as HTMLElement).closest<HTMLElement>("[data-name]")?.dataset.name;
      if (!name || !open) return;
      clicks.push(name);
      gone.add(name);
      render();
    };
    controller = startAutoDraftController("sleeper", () => {}, {
      readPicks: async () => ({
        type: "FANTASY_DRAFT_SYNC", provider: "sleeper", observedAt: "2026-10-02T12:00:00Z",
        roomUrl: ROOM_URLS.sleeper, readSucceeded: log !== null, picks: log ?? [],
      }),
    });
    await controller.handleCommand({
      type: "FANTASY_AUTODRAFT_ARM", provider: "sleeper", live: true, pickDelayMs: 2500, queue,
      rounds: 15, teams: 12, userTeam: 1, positionLimits: [], roundRules: [], ...command,
    });
  }

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(visibleRect);
    queue = receivers;
    gone = new Set();
    log = null;
    clicks = [];
    offTurnButton = "<button disabled>Draft</button>";
    listGone = false;
    extraButton = "";
  });

  afterEach(() => {
    controller.stop();
    document.onclick = null;
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.body.innerHTML = "";
  });

  describe.each(["<button disabled>Draft</button>", "<button>Queue</button>"])("with %s off turn", (button) => {
    beforeEach(() => { offTurnButton = button; });

    // The old scan was still running at 20 seconds and had given up by 60.
    it.each([20_000, 60_000])("drafts the first player when a lobby chat line came %d ms before the start", async (ms) => {
      log = [];
      await start();
      setTurn(false);
      await jest.advanceTimersByTimeAsync(ms);
      expect(clicks).toEqual([]);
      setTurn(true);
      await jest.advanceTimersByTimeAsync(1500);
      expect(clicks).toEqual([]);
      await jest.advanceTimersByTimeAsync(8500);
      expect(clicks).toEqual(["First1 Last1"]);
    });

    it("drafts the best player left when the log is down and the turn opens after a chat line", async () => {
      await start({ userTeam: 6 });
      setTurn(false);
      for (let pick = 1; pick <= 5; pick += 1) {
        await jest.advanceTimersByTimeAsync(5000);
        gone.add(`First${pick} Last${pick}`);
        render();
      }
      expect(clicks).toEqual([]);
      setTurn(true);
      await jest.advanceTimersByTimeAsync(12_000);
      expect(clicks).toEqual(["First6 Last6"]);
    });

    it("takes the next turn after a submission with the log down and the chat line still up", async () => {
      await start();
      setTurn(true);
      await jest.advanceTimersByTimeAsync(20_000);
      // The buttons never closed, so it is still the same turn.
      expect(clicks).toEqual(["First1 Last1"]);
      setTurn(false);
      await jest.advanceTimersByTimeAsync(30_000);
      setTurn(true);
      await jest.advanceTimersByTimeAsync(12_000);
      expect(clicks).toEqual(["First1 Last1", "First2 Last2"]);
    });
  });

  it("still drafts from a list that stays empty until it is searched", async () => {
    await start();
    const input = document.querySelector("input")!;
    input.addEventListener("input", () => { if (!input.value) document.getElementById("rows")!.innerHTML = ""; });
    setTurn(true);
    document.getElementById("rows")!.innerHTML = "";
    await jest.advanceTimersByTimeAsync(8000);
    expect(clicks).toEqual(["First1 Last1"]);
  });

  const lateRounds: Entry[] = [
    ...receivers.slice(0, 5),
    { name: "Houston Texans", team: "HOU", position: "DST", rank: 6 },
    { name: "Denver Broncos", team: "DEN", position: "DST", rank: 7 },
    { name: "Jake Bates", team: "DET", position: "K", rank: 8 },
  ];
  const lateRules = [{ round: 2, position: "DST" }, { round: 3, position: "K" }];

  it("reaches the DST and K rounds from its own submissions when the log is down for good", async () => {
    queue = lateRounds;
    await start({ rounds: 3, roundRules: lateRules });
    for (let turn = 0; turn < 3; turn += 1) {
      setTurn(true, "<p>You are on the clock</p>");
      await jest.advanceTimersByTimeAsync(10_000);
      setTurn(false, "<p>Another team is picking</p>");
      await jest.advanceTimersByTimeAsync(5000);
    }
    expect(clicks).toEqual(["First1 Last1", "Houston Texans", "Jake Bates"]);
  });

  it("counts its DST when the log records it only after the confirmation reads", async () => {
    queue = lateRounds;
    log = others(1, 22);
    await start({ rounds: 3, userTeam: 2, roundRules: lateRules });
    setTurn(true, "<p>You are on the clock</p>");
    await jest.advanceTimersByTimeAsync(10_000);
    expect(clicks).toEqual(["Houston Texans"]);
    setTurn(false, "<p>Another team is picking</p>");
    log = [...log, { pickNumber: 23, name: "Houston Texans", team: "HOU", position: "DST" }, ...others(24, 25)];
    await jest.advanceTimersByTimeAsync(3000);
    setTurn(true, "<p>You are on the clock</p>");
    await jest.advanceTimersByTimeAsync(10_000);
    expect(clicks).toEqual(["Houston Texans", "Jake Bates"]);
  });

  it("skips the players the log names, and only on a certain match", async () => {
    log = receivers.slice(0, 100).map(({ name, team, position }, index) => ({
      pickNumber: index + 1, name, team, position,
    }));
    gone = new Set(receivers.slice(0, 100).map((entry) => entry.name));
    // Someone else with the same name on another team. The queue's player is still there.
    log[89] = { ...log[89], team: "BUF" };
    gone.delete("First90 Last90");
    await start({ userTeam: 5 });
    setTurn(true, "<p>You are on the clock</p>");
    await jest.advanceTimersByTimeAsync(5000);
    expect(clicks).toEqual(["First90 Last90"]);
  });

  describe("when the list keeps drafted players with a disabled button", () => {
    const drafted = receivers.slice(0, 29);
    beforeEach(() => {
      listGone = true;
      gone = new Set(drafted.map((entry) => entry.name));
    });

    it.each(["", "First3 Last3"])("drafts on the log's word with \"%s\" in the search box", async (text) => {
      log = drafted.map(({ name, team, position }, index) => ({ pickNumber: index + 1, name, team, position }));
      await start({ userTeam: 6 });
      document.querySelector("input")!.value = text;
      setTurn(true, "<p>You are on the clock</p>");
      await jest.advanceTimersByTimeAsync(6000);
      expect(clicks).toEqual(["First30 Last30"]);
    });

    it("looks further down the list when the log is down", async () => {
      await start({ userTeam: 6 });
      setTurn(true, "<p>You are on the clock</p>");
      await jest.advanceTimersByTimeAsync(15_000);
      expect(clicks).toEqual(["First30 Last30"]);
    });
  });

  it("goes back to the best player when the buttons open partway through the search", async () => {
    log = others(1, 5);
    await start({ userTeam: 6 });
    setTurn(false);
    await jest.advanceTimersByTimeAsync(8000);
    expect(clicks).toEqual([]);
    setTurn(true);
    await jest.advanceTimersByTimeAsync(2000);
    expect(clicks).toEqual(["First1 Last1"]);
  });

  it("does not submit twice when the buttons close and reopen while a pick settles with the log down", async () => {
    await start();
    setTurn(true);
    await jest.advanceTimersByTimeAsync(5000);
    expect(clicks).toEqual(["First1 Last1"]);
    setTurn(false);
    await jest.advanceTimersByTimeAsync(3000);
    setTurn(true);
    await jest.advanceTimersByTimeAsync(30_000);
    expect(clicks).toEqual(["First1 Last1"]);
  });

  it("waits for a click to settle when a hand pick moves the log on to the next pick", async () => {
    log = others(1, 11);
    await start({ userTeam: 12 });
    setTurn(true, "<p>You are on the clock</p>");
    await jest.advanceTimersByTimeAsync(4000);
    expect(clicks).toEqual(["First1 Last1"]);
    // The log was behind, so the click landed on pick 13 and is still settling.
    log = others(1, 12);
    await jest.advanceTimersByTimeAsync(9000);
    expect(clicks).toEqual(["First1 Last1"]);
    // Nothing came of it, so the turn is not given up.
    await jest.advanceTimersByTimeAsync(8000);
    expect(clicks).toEqual(["First1 Last1", "First2 Last2"]);
  });

  it("goes back to a listed player when the buttons closed and reopened during the search", async () => {
    log = others(1, 5);
    gone = new Set(["First1 Last1"]);
    await start({ userTeam: 6 });
    setTurn(true);
    for (let elapsed = 0; elapsed < 5000; elapsed += 10) {
      await jest.advanceTimersByTimeAsync(10);
      if (document.querySelector("input")!.value === "First1 Last1") break;
    }
    setTurn(false);
    await jest.advanceTimersByTimeAsync(1000);
    setTurn(true);
    await jest.advanceTimersByTimeAsync(3000);
    expect(clicks).toEqual(["First2 Last2"]);
  });

  it("drafts from a row that also has a disabled select button", async () => {
    extraButton = "<button disabled>Select</button>";
    await start();
    setTurn(true, "<p>You are on the clock</p>");
    await jest.advanceTimersByTimeAsync(8000);
    expect(clicks).toEqual(["First1 Last1"]);
  });

  it("spaces out its searches while a chat line stays up and no button is open", async () => {
    offTurnButton = "<button>Queue</button>";
    await start({ userTeam: 6 });
    let writes = 0;
    document.querySelector("input")!.addEventListener("input", () => { writes += 1; });
    setTurn(false);
    await jest.advanceTimersByTimeAsync(67_000);
    expect(writes).toBeLessThanOrEqual(21);
    setTurn(true);
    await jest.advanceTimersByTimeAsync(5000);
    expect(clicks).toEqual(["First1 Last1"]);
  });
});
