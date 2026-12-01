import {
  acceptsDraftSync,
  autoDraftRoomIdentity,
  createDraftCommandSession,
  draftRoomUrl,
  requestActiveDraftSync,
  type DraftTabTarget,
} from "../draft-tab";

const roomA = "https://fantasy.espn.com/football/draft?leagueId=1&seasonId=2026";
const roomB = "https://fantasy.espn.com/football/draft?leagueId=2&seasonId=2026";

describe("draft tab binding", () => {
  it("sends Stop to the armed tab after the user switches tabs", async () => {
    const query = jest.fn().mockResolvedValue([{ id: 1, url: roomA }]);
    const sendMessage = jest.fn().mockResolvedValue({ armed: true });
    const tabs = { query, sendMessage } as unknown as Pick<typeof chrome.tabs, "query" | "sendMessage">;
    const session = createDraftCommandSession();
    await session.send({ type: "FANTASY_AUTODRAFT_ARM", provider: "espn" }, tabs);
    expect(sendMessage).toHaveBeenCalledWith(1, {type: "FANTASY_AUTODRAFT_ARM", provider: "espn", roomUrl: roomA});
    query.mockResolvedValue([{ id: 2, url: roomB }]);
    sendMessage.mockResolvedValue({ armed: false });
    await session.send({ type: "FANTASY_AUTODRAFT_DISARM", provider: "espn" }, tabs);
    expect(query).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenLastCalledWith(1, { type: "FANTASY_AUTODRAFT_DISARM", provider: "espn" });
    expect(session.getTarget()).toBeNull();
  });

  it("identifies actual provider rooms and rejects league pages", () => {
    expect(autoDraftRoomIdentity(roomA, "espn")).toBe("espn:2026:1");
    expect(autoDraftRoomIdentity(roomB, "espn")).not.toBe(autoDraftRoomIdentity(roomA, "espn"));
    expect(autoDraftRoomIdentity(roomA.replace("/draft", "/team"), "espn")).toBeNull();
    expect(autoDraftRoomIdentity("https://sleeper.com/draft/nfl/111111111111", "sleeper")).toBe("sleeper:111111111111");
    expect(autoDraftRoomIdentity("https://sleeper.com/leagues/111111111111", "sleeper")).toBeNull();
    expect(autoDraftRoomIdentity("https://sleeper.com/draft/nfl/111111111111", "espn")).toBeNull();
  });

  it("retains the armed target after a lost response and refuses a second room", async () => {
    const query = jest.fn().mockResolvedValue([{ id: 1, url: roomA }]);
    const sendMessage = jest.fn().mockRejectedValue(new Error("Lost response"));
    const tabs = { query, sendMessage } as unknown as Pick<typeof chrome.tabs, "query" | "sendMessage">;
    const session = createDraftCommandSession();
    const arm = { type: "FANTASY_AUTODRAFT_ARM", provider: "espn" } as const;
    await expect(session.send(arm, tabs)).rejects.toThrow("Lost response");
    query.mockResolvedValue([{ id: 2, url: roomB }]);
    await expect(session.send(arm, tabs)).rejects.toThrow("Stop the armed draft");
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(session.getTarget()?.tabId).toBe(1);
  });

  it("rejects background tabs and same-tab navigation to another draft", () => {
    const target = { tabId: 1, roomUrl: draftRoomUrl(roomA)! };
    const message = {
      type: "FANTASY_DRAFT_SYNC", provider: "espn", picks: [],
      observedAt: "2026-09-14T12:00:00Z", roomUrl: roomA,
    } as const;
    const sync = { ...message, picks: [] };
    expect(acceptsDraftSync(target, sync, { tab: { id: 1, url: roomA } })).toBe(true);
    expect(acceptsDraftSync(target, sync, { tab: { id: 2, url: roomA } })).toBe(false);
    expect(acceptsDraftSync(target, { ...sync, roomUrl: roomB }, { tab: { id: 1, url: roomB } })).toBe(false);
    expect(acceptsDraftSync(target, sync, { tab: { id: 1, url: roomB } })).toBe(false);
    expect(acceptsDraftSync(target, { ...sync, roomUrl: undefined }, { tab: { id: 1, url: roomA } })).toBe(false);
    expect(acceptsDraftSync(null, sync, { tab: { id: 1, url: roomA } })).toBe(false);
  });
});

describe("requestActiveDraftSync", () => {
  const sync = {
    type: "FANTASY_DRAFT_SYNC", provider: "espn", picks: [],
    observedAt: "2026-09-14T12:00:00Z", roomUrl: roomA,
  } as const;
  type Tabs = Pick<typeof chrome.tabs, "query" | "sendMessage">;

  it("binds the active provider room once and keeps asking it after a tab switch", async () => {
    const query = jest.fn().mockResolvedValue([{ id: 1, url: roomA }]);
    const sendMessage = jest.fn().mockResolvedValue(sync);
    const tabs = { query, sendMessage } as unknown as Tabs;
    const binding: { current: DraftTabTarget | null } = { current: null };

    await expect(requestActiveDraftSync("espn", binding, tabs)).resolves.toEqual(sync);
    expect(binding.current).toEqual({ tabId: 1, roomUrl: draftRoomUrl(roomA) });
    expect(sendMessage).toHaveBeenCalledWith(1, { type: "FANTASY_DRAFT_SYNC_REQUEST" });

    query.mockResolvedValue([{ id: 2, url: roomB }]);
    await requestActiveDraftSync("espn", binding, tabs);
    expect(query).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenLastCalledWith(1, { type: "FANTASY_DRAFT_SYNC_REQUEST" });
  });

  it("binds nothing when the active tab is another provider or not a room", async () => {
    const sendMessage = jest.fn();
    const binding: { current: DraftTabTarget | null } = { current: null };
    for (const url of ["https://sleeper.com/draft/nfl/111111111111", "https://example.com/", undefined]) {
      const query = jest.fn().mockResolvedValue([{ id: 3, url }]);
      await expect(
        requestActiveDraftSync("espn", binding, { query, sendMessage } as unknown as Tabs)
      ).resolves.toBeNull();
    }
    expect(binding.current).toBeNull();
    expect(sendMessage).not.toHaveBeenCalled();
    await expect(requestActiveDraftSync("espn", binding, undefined)).resolves.toBeNull();
  });

  it("drops a reply from another room, a malformed reply, and a lost reply", async () => {
    const binding = { current: { tabId: 1, roomUrl: draftRoomUrl(roomA)! } };
    const query = jest.fn();
    const sendMessage = jest.fn().mockResolvedValueOnce({ ...sync, roomUrl: roomB });
    const tabs = { query, sendMessage } as unknown as Tabs;
    await expect(requestActiveDraftSync("espn", binding, tabs)).resolves.toBeNull();
    sendMessage.mockResolvedValueOnce({ type: "SOMETHING_ELSE" });
    await expect(requestActiveDraftSync("espn", binding, tabs)).resolves.toBeNull();
    sendMessage.mockRejectedValueOnce(new Error("Receiving end does not exist"));
    await expect(requestActiveDraftSync("espn", binding, tabs)).resolves.toBeNull();
    expect(query).not.toHaveBeenCalled();
    expect(binding.current.tabId).toBe(1);
  });
});
