import {
  detectFantasyDraftProvider,
  isFantasyDraftSyncMessage,
  type FantasyDraftSyncMessage,
  type FantasyDraftSyncProvider,
} from "@/lib/fantasyCompanion";
import type { AutoDraftCommand } from "./autodraft-controller";
import { extractEspnDraftContext, extractSleeperDraftId } from "./draft-pick-sync";

export interface DraftTabTarget {
  tabId: number;
  roomUrl: string;
}

/** A provider room id survives harmless query/hash changes, but never another draft. */
export function autoDraftRoomIdentity(raw: string | undefined, provider: AutoDraftCommand["provider"]): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || detectFantasyDraftProvider(url.hostname) !== provider) return null;
    if (provider === "sleeper") {
      const id = extractSleeperDraftId(raw);
      return id ? `sleeper:${id}` : null;
    }
    if (!/^\/football\/draft(?:\/|$)/.test(url.pathname)) return null;
    const context = extractEspnDraftContext(raw);
    return context && /^\d+$/.test(context.leagueId)
      ? `espn:${context.season}:${context.leagueId}`
      : null;
  } catch {
    return null;
  }
}

export function draftRoomUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!detectFantasyDraftProvider(url.hostname)) return null;
    url.hash = "";
    url.searchParams.sort();
    return url.href;
  } catch {
    return null;
  }
}

export function acceptsDraftSync(
  target: DraftTabTarget | null,
  message: FantasyDraftSyncMessage,
  sender: { tab?: { id?: number; url?: string } },
): boolean {
  return Boolean(target && sender.tab?.id === target.tabId &&
    draftRoomUrl(sender.tab.url) === target.roomUrl &&
    draftRoomUrl(message.roomUrl) === target.roomUrl);
}

/**
 * Asks the bound draft tab for its pick log, binding the active tab first when
 * nothing is bound and it is the provider's room. Once bound, the panel keeps
 * asking that tab even after the user switches tabs.
 */
export async function requestActiveDraftSync(
  provider: FantasyDraftSyncProvider,
  binding: { current: DraftTabTarget | null },
  tabs: Pick<typeof chrome.tabs, "query" | "sendMessage"> | undefined,
): Promise<FantasyDraftSyncMessage | null> {
  if (!tabs?.query) return null;
  if (!binding.current) {
    const [tab] = await tabs.query({ active: true, currentWindow: true });
    const roomUrl = draftRoomUrl(tab?.url);
    if (tab?.id === undefined || !roomUrl || detectFantasyDraftProvider(new URL(roomUrl).hostname) !== provider) {
      return null;
    }
    binding.current = { tabId: tab.id, roomUrl };
  }
  const target = binding.current;
  try {
    const response = await tabs.sendMessage(target.tabId, {
      type: "FANTASY_DRAFT_SYNC_REQUEST",
    }) as unknown;
    return isFantasyDraftSyncMessage(response) && acceptsDraftSync(target, response, {
      tab: { id: target.tabId, url: target.roomUrl },
    }) ? response : null;
  } catch {
    return null;
  }
}

// The binding survives view changes within the side panel. Stop never queries
// the active tab, which may have changed since the user armed the controller.
export function createDraftCommandSession() {
  let target: DraftTabTarget | null = null;
  return {
    getTarget: () => target,
    async send(command: AutoDraftCommand, tabs: Pick<typeof chrome.tabs, "query" | "sendMessage">) {
      if (command.type === "FANTASY_AUTODRAFT_ARM") {
        const [tab] = await tabs.query({ active: true, currentWindow: true });
        const roomUrl = draftRoomUrl(tab?.url);
        if (tab?.id === undefined || !roomUrl ||
            !autoDraftRoomIdentity(roomUrl, command.provider)) {
          throw new Error("Open the matching draft room before arming autodraft.");
        }
        if (target && (target.tabId !== tab.id || target.roomUrl !== roomUrl)) {
          throw new Error("Stop the armed draft before arming another room.");
        }
        // Retain the target even if a response is lost, so Stop can still reach it.
        target = { tabId: tab.id, roomUrl };
      }
      if (!target) throw new Error("No draft tab has been armed in this panel.");
      const response: unknown = await tabs.sendMessage(target.tabId,
        command.type === "FANTASY_AUTODRAFT_ARM" ? { ...command, roomUrl: target.roomUrl } : command);
      if (command.type === "FANTASY_AUTODRAFT_DISARM" && response &&
          typeof response === "object" && "armed" in response && response.armed === false) {
        target = null;
      }
      return response;
    },
  };
}
