import {
  detectFantasyDraftProvider,
  findFantasyDraftSyncPlayer,
  getDraftRoundForPick,
  getDraftTeamForPick,
  type FantasyCompanionDraftOrder,
  type FantasyDraftObservedPick,
} from "@/lib/fantasyCompanion";
import { autoDraftRoomIdentity } from "./draft-tab";
import type { DraftPickRead } from "./draft-pick-sync";

export type AutoDraftProvider = "espn" | "sleeper";

export interface AutoDraftCandidate {
  name: string;
  team: string;
  position: string;
  rank: number;
}

export interface AutoDraftPositionLimit {
  position: string;
  maximum: number;
}

export interface AutoDraftRoundRule {
  round: number;
  position: string;
}

export interface AutoDraftCommand {
  type: "FANTASY_AUTODRAFT_ARM" | "FANTASY_AUTODRAFT_DISARM";
  provider: AutoDraftProvider;
  /** Captured by the side panel before sending the arm command to this tab. */
  roomUrl?: string;
  live?: boolean;
  pickDelayMs?: number;
  queue?: AutoDraftCandidate[];
  rounds?: number;
  teams?: number;
  userTeam?: number;
  draftOrder?: FantasyCompanionDraftOrder;
  positionLimits?: AutoDraftPositionLimit[];
  roundRules?: AutoDraftRoundRule[];
}

type AutoDraftPhase =
  | "ready"
  | "armed"
  | "waiting"
  | "searching"
  | "dry-run"
  | "submitted"
  | "confirmed"
  | "stopped"
  | "error";

export interface AutoDraftStatus {
  type: "FANTASY_AUTODRAFT_STATUS";
  provider: AutoDraftProvider;
  phase: AutoDraftPhase;
  message: string;
  armed: boolean;
  live: boolean;
  candidate?: AutoDraftCandidate;
  updatedAt: string;
}

interface AutoDraftRuntime {
  provider: AutoDraftProvider;
  roomIdentity: string | null;
  armed: boolean;
  live: boolean;
  queue: AutoDraftCandidate[];
  rounds: number;
  slotContext: { teams: number; userTeam: number; draftOrder: FantasyCompanionDraftOrder } | null;
  positionLimits: AutoDraftPositionLimit[];
  roundRules: AutoDraftRoundRule[];
  /** The last verified log. Picks only accumulate, so it stays true when a later read fails. */
  lastLog: VerifiedPickLog | null;
  /** Queue players the last verified log does not name. */
  remaining: AutoDraftCandidate[];
  /** Players this controller clicked. They count only until the log can speak for them. */
  submitted: AutoDraftCandidate[];
  pickDelayMs: number;
  turnStartedAt: number | null;
  /** The next open pick in the last verified log read while the page kept saying it is the user's turn. */
  turnPick: number | null;
  /** The last turn acted on. The pick is null when the log could not name it. */
  acted: { pick: number | null; candidate: AutoDraftCandidate | null; at: number } | null;
  /** The player list has shown an enabled draft button with nothing in the search box. */
  listShowedOpen: boolean;
  /** When the draft buttons went away after acting. It clears if they come back too soon to be a new turn. */
  closedSince: number | null;
  /** The last look at the page found an enabled draft button. */
  pageOpen: boolean;
  /** Failed searches for an open button are spaced further apart each time, since a chat line can last for hours. */
  probe: { waitMs: number; nextAt: number };
  working: boolean;
  /** Bumped by every command so a tick that awaited across an arm or disarm never acts on stale intent. */
  generation: number;
}

interface VerifiedPickLog {
  picks: FantasyDraftObservedPick[];
  /** The first open pick. Keepers can already fill later ones. */
  nextPick: number;
}

/** Page text can repeat for hours, so the reads it prompts are spaced like the pick sync's own polls. */
const TURN_READ_INTERVAL_MS = 2500;
const ENDED_READ_INTERVAL_MS = 10_000;
/**
 * With the log down, how long the buttons must stay gone before the turn acted
 * on counts as over. A pick that is still settling can disable them for a few
 * seconds, and missing a turn is better than submitting twice in one.
 */
const TURN_OVER_MS = 20_000;
/**
 * How long a click can take to reach the log. A pick made by hand can move the
 * log on while a click is still settling, so the next pick waits until the log
 * names the clicked player or this long has passed.
 */
const PICK_SETTLE_MS = 15_000;

interface PageRow {
  element: HTMLElement;
  text: string;
}

const ON_CLOCK_PATTERNS = [
  /\byou are on the clock\b/i,
  /\byou're on the clock\b/i,
  /\bit(?:'|’)s your turn\b/i,
  /\byour turn to pick\b/i,
  /\bit is your pick\b/i,
  /\byour pick is now\b/i,
];

const STOPPED_PATTERNS = [
  /draft complete/i,
  /draft has ended/i,
  /the draft is over/i,
];

const SEARCH_SELECTORS = [
  'input[type="search"]',
  'input[placeholder*="Search" i]',
  'input[aria-label*="Search" i]',
  'input[placeholder*="player" i]',
  'input[aria-label*="player" i]',
];

const ROW_SELECTORS = [
  "[data-player-id]",
  "[data-testid*='player' i]",
  "[class*='player-row' i]",
  "[class*='playerRow' i]",
  "[role='row']",
  "tr",
  "li",
  "button",
  "[role='button']",
].join(",");

/** A draft control is a real button whose label starts with the verb. */
const ACTION_PATTERN = /^\s*(draft|select)\b/i;
const NOT_ACTION_PATTERN = /\b(queue|watch|remove|undo|cancel)\b/i;
const CONFIRM_PATTERN = /^\s*(confirm|draft|select player|make pick)\b/i;
const DEFENSE_TOKENS = ["dst", "d st", "def", "defense"];

export function detectAutoDraftProvider(
  hostname = window.location.hostname
): AutoDraftProvider | null {
  const provider = detectFantasyDraftProvider(hostname);
  return provider === "underdog" ? null : provider;
}

export function normalizeAutoDraftName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv)\.?\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function isVisible(element: Element): element is HTMLElement {
  if (!(element instanceof HTMLElement)) return false;
  const style = window.getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  return (
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    style.opacity !== "0" &&
    rect.width > 0 &&
    rect.height > 0
  );
}

function isEnabled(element: Element): element is HTMLElement {
  return (
    isVisible(element) &&
    !(element instanceof HTMLButtonElement && element.disabled) &&
    element.getAttribute("aria-disabled") !== "true"
  );
}

function visiblePageText(): string {
  return document.body?.innerText ?? document.body?.textContent ?? "";
}

export function pageSaysUserIsOnClock(text = visiblePageText()): boolean {
  return ON_CLOCK_PATTERNS.some((pattern) => pattern.test(text));
}

function pageSaysDraftStopped(text = visiblePageText()): boolean {
  return STOPPED_PATTERNS.some((pattern) => pattern.test(text));
}

export function isCandidateEligible(
  candidate: AutoDraftCandidate,
  round: number,
  drafted: readonly { position?: string }[],
  positionLimits: readonly AutoDraftPositionLimit[],
  roundRules: readonly AutoDraftRoundRule[]
): boolean {
  const draftedCount = drafted.filter((pick) => pick.position === candidate.position).length;
  const rule = roundRules.find((entry) => entry.position === candidate.position);
  if (rule) {
    // A reserved position (K, DST) is only drafted in its own round or later,
    // and never twice.
    return round >= rule.round && draftedCount === 0;
  }
  // From its round on, a reserved position that is still empty comes before any other player.
  if (roundRules.some((entry) => entry.round <= round &&
      !drafted.some((pick) => pick.position === entry.position))) return false;
  const limit = positionLimits.find((entry) => entry.position === candidate.position);
  return !limit || draftedCount < limit.maximum;
}

function findSearchInput(): HTMLInputElement | null {
  for (const selector of SEARCH_SELECTORS) {
    const candidates = Array.from(document.querySelectorAll(selector));
    const input = candidates.find(
      (candidate): candidate is HTMLInputElement =>
        candidate instanceof HTMLInputElement && isEnabled(candidate)
    );
    if (input) return input;
  }
  return null;
}

function setNativeInputValue(input: HTMLInputElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  );
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

/** textContent runs adjacent spans together ("BrownDET"), so join text nodes with spaces. */
function elementText(element: Element): string {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  while (walker.nextNode()) parts.push(walker.currentNode.textContent ?? "");
  return parts.join(" ");
}

function labelParts(element: Element): string[] {
  return [
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    elementText(element),
  ]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.replace(/\s+/g, " ").trim());
}

function includesPhrase(text: string, phrase: string): boolean {
  return ` ${text} `.includes(` ${phrase} `);
}

/** Name, team, and position all have to appear as whole words in the row text. */
export function rowMatchesCandidate(text: string, candidate: AutoDraftCandidate): boolean {
  const name = normalizeAutoDraftName(candidate.name);
  const team = normalizeAutoDraftName(candidate.team);
  const position = normalizeAutoDraftName(candidate.position);
  const isDefense = position === "dst";
  const nameMatches =
    includesPhrase(text, name) ||
    // Providers label a defense by nickname ("Texans D/ST").
    (isDefense && includesPhrase(text, name.split(" ").at(-1) ?? name));
  if (!nameMatches) return false;
  if (team && !includesPhrase(text, team)) return false;
  if (!position) return true;
  return isDefense
    ? DEFENSE_TOKENS.some((token) => includesPhrase(text, token))
    : includesPhrase(text, position);
}

function pickMatchesCandidate(pick: FantasyDraftObservedPick, candidate: AutoDraftCandidate): boolean {
  return rowMatchesCandidate(
    normalizeAutoDraftName(`${pick.name} ${pick.team ?? ""} ${pick.position ?? ""}`),
    candidate
  );
}

function collectRows(): PageRow[] {
  return Array.from(document.querySelectorAll(ROW_SELECTORS)).flatMap((element) =>
    element instanceof HTMLElement
      ? [{ element, text: normalizeAutoDraftName(labelParts(element).join(" ")) }]
      : []
  );
}

/** The queue without the players the log names. An unclear match is left in, so the page still decides. */
function unloggedCandidates(
  picks: readonly FantasyDraftObservedPick[],
  queue: readonly AutoDraftCandidate[]
): AutoDraftCandidate[] {
  const logged = new Set(
    picks
      .filter((pick) => pick.position && pick.team)
      .map((pick) => findFantasyDraftSyncPlayer(pick, queue))
  );
  return queue.filter((candidate) => !logged.has(candidate));
}

function isDraftAction(element: Element): boolean {
  const parts = labelParts(element);
  return (
    parts.some((part) => ACTION_PATTERN.test(part)) &&
    !parts.some((part) => NOT_ACTION_PATTERN.test(part))
  );
}

function findActionInRow(row: HTMLElement): HTMLElement | null {
  if (row.matches("button, [role='button']")) {
    return isEnabled(row) && isDraftAction(row) ? row : null;
  }
  const actions = Array.from(row.querySelectorAll("button, [role='button']")).filter(
    (action): action is HTMLElement => isEnabled(action) && isDraftAction(action)
  );
  return actions.length === 1 ? actions[0] : null;
}

/**
 * The innermost visible rows that carry the candidate's name, team, and
 * position and hold exactly one enabled draft button. One row is a match,
 * none means the player is gone, and more than one is uncertain.
 */
function findDraftControl(
  candidate: AutoDraftCandidate,
  rows: readonly PageRow[]
): { row: HTMLElement; action: HTMLElement } | "ambiguous" | null {
  const matching = rows.filter((row) => rowMatchesCandidate(row.text, candidate));
  const innermost = matching.filter(
    (row) =>
      !matching.some(
        (other) => other !== row && row.element !== other.element && row.element.contains(other.element)
      )
  );
  const controls = innermost.flatMap((row) => {
    if (!isVisible(row.element)) return [];
    const action = findActionInRow(row.element);
    return action ? [{ row: row.element, action }] : [];
  });
  if (controls.length === 0) return null;
  if (controls.length > 1) return "ambiguous";
  return controls[0];
}

/** Whether a ranked player's draft button is enabled, or null when no such button is showing. */
function draftButtonsEnabled(queue: readonly AutoDraftCandidate[]): boolean | null {
  let enabled: boolean | null = null;
  const rows = collectRows();
  for (const { element, text } of rows) {
    const actions = (element.matches("button, [role='button']")
      ? [element]
      : Array.from(element.querySelectorAll("button, [role='button']"))
    ).filter((action) => isVisible(action) && isDraftAction(action));
    const candidate = actions.length > 0 && queue.find((entry) => rowMatchesCandidate(text, entry));
    if (!candidate) continue;
    if (findActionInRow(element) && findDraftControl(candidate, rows)) return true;
    if (!actions.some(isEnabled)) enabled = false;
  }
  return enabled;
}

function clearSearch(): void {
  const search = findSearchInput();
  if (search?.value) setNativeInputValue(search, "");
}

function findConfirmationButton(candidate: AutoDraftCandidate, queue: readonly AutoDraftCandidate[]): HTMLElement | null {
  const dialogs = Array.from(
    document.querySelectorAll("[role='dialog'], [aria-modal='true']")
  ).filter(isVisible);

  if (dialogs.length === 0) return null;
  const text = dialogs.length === 1 ? normalizeAutoDraftName(elementText(dialogs[0])) : "";
  if (dialogs.length !== 1 || !rowMatchesCandidate(text, candidate) ||
      queue.filter(entry => rowMatchesCandidate(text, entry)).length !== 1) {
    throw new UncertainPlayerError("the confirmation dialog does not identify exactly one selected player");
  }
  for (const scope of dialogs) {
    const buttons = Array.from(
      scope.querySelectorAll("button, [role='button']")
    ).filter(isEnabled);
    const confirmations = buttons.filter((button) =>
      labelParts(button).some(part => CONFIRM_PATTERN.test(part)) &&
      !labelParts(button).some(part => NOT_ACTION_PATTERN.test(part))
    );
    if (confirmations.length !== 1) {
      throw new UncertainPlayerError("the confirmation dialog has no unique draft action");
    }
    return confirmations[0];
  }
  return null;
}

function clickElement(element: HTMLElement, ensureActive: () => void, ensureTarget: () => void): void {
  ensureActive();
  if (typeof element.scrollIntoView === "function") {
    element.scrollIntoView({ block: "center", inline: "nearest" });
  }
  ensureActive();
  if (!element.isConnected || !isEnabled(element)) {
    throw new UncertainPlayerError("the draft action changed before it could be clicked");
  }
  ensureTarget();
  element.click();
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

class UncertainPlayerError extends Error {}

/**
 * A page can show no enabled draft button because the list is filtered, only
 * fills on a search, or opens with drafted players. The lowest ranked players are the least likely to be gone, so
 * a few of those names settle it without walking the whole queue.
 */
async function pageOffersDraft(
  queue: readonly AutoDraftCandidate[],
  available: readonly AutoDraftCandidate[],
  ensureActive: () => void,
): Promise<boolean> {
  let enabled = draftButtonsEnabled(queue) === true;
  const search = findSearchInput();
  if (enabled || !search) return enabled;
  for (const text of ["", ...available.slice(-5).reverse().map((candidate) => candidate.name)]) {
    setNativeInputValue(search, text);
    await wait(200);
    ensureActive();
    enabled = draftButtonsEnabled(queue) === true;
    if (enabled) break;
  }
  clearSearch();
  return enabled;
}

async function findAvailableCandidate(
  queue: readonly AutoDraftCandidate[],
  ensureActive: () => void,
  pageOpen: boolean,
  logUp: boolean,
): Promise<{
  candidate: AutoDraftCandidate;
  row: HTMLElement;
  action: HTMLElement;
} | null> {
  const search = findSearchInput();
  if (search) {
    ensureActive();
    search.focus();
    setNativeInputValue(search, "");
    await wait(250);
    ensureActive();
  }

  const missed: AutoDraftCandidate[] = [];
  const listed: AutoDraftCandidate[] = [];
  // Search each preferred player before considering a lower-ranked mounted row.
  // A virtualized or position-filtered list cannot prove that a player is gone.
  for (const candidate of queue) {
    ensureActive();
    let rows = collectRows();
    let control = findDraftControl(candidate, rows);
    if (!control && search) {
      search.focus();
      setNativeInputValue(search, candidate.name);
      await wait(200);
      ensureActive();
      rows = collectRows();
      control = findDraftControl(candidate, rows);
    }
    if (control === "ambiguous") {
      throw new UncertainPlayerError(`more than one draft control matched ${candidate.name}`);
    }
    if (control) {
      // The page may have opened partway down, so look at the skipped players
      // again. If it was open at the start, the buttons can still have closed
      // for a while. The log rules out the drafted players, so with the log up
      // a skipped player who was still listed is worth a second look.
      const again = !pageOpen ? missed : logUp ? listed : [];
      return again.length > 0
        ? findAvailableCandidate([...again, candidate], ensureActive, true, false)
        : { candidate, ...control };
    }
    missed.push(candidate);
    if (rows.some((row) => isVisible(row.element) && rowMatchesCandidate(row.text, candidate))) listed.push(candidate);
    if (!search) {
      throw new UncertainPlayerError(`the page cannot check availability for ${candidate.name}`);
    }
  }

  if (!search) return null;
  setNativeInputValue(search, "");
  return null;
}

function createStatus(
  runtime: AutoDraftRuntime,
  phase: AutoDraftPhase,
  message: string,
  candidate?: AutoDraftCandidate
): AutoDraftStatus {
  return {
    type: "FANTASY_AUTODRAFT_STATUS",
    provider: runtime.provider,
    phase,
    message,
    armed: runtime.armed,
    live: runtime.live,
    candidate,
    updatedAt: new Date().toISOString(),
  };
}

export function startAutoDraftController(
  provider: AutoDraftProvider,
  publish: (status: AutoDraftStatus) => void,
  options: {
    getHref?: () => string;
    readPicks?: () => Promise<DraftPickRead>;
  } = {},
): {
  handleCommand: (command: AutoDraftCommand) => Promise<AutoDraftStatus>;
  stop: () => void;
} {
  const runtime: AutoDraftRuntime = {
    provider,
    roomIdentity: null,
    armed: false,
    live: false,
    queue: [],
    rounds: Number.POSITIVE_INFINITY,
    slotContext: null,
    positionLimits: [],
    roundRules: [],
    lastLog: null,
    remaining: [],
    submitted: [],
    pickDelayMs: 2500,
    turnStartedAt: null,
    turnPick: null,
    acted: null,
    listShowedOpen: false,
    closedSince: null,
    pageOpen: false,
    probe: { waitMs: 0, nextAt: 0 },
    working: false,
    generation: 0,
  };
  let intervalId: number | null = null;
  let lastPhase: AutoDraftPhase | null = null;
  let lastMessage = "";
  let lastRead: { log: VerifiedPickLog | null; at: number } | null = null;
  const getHref = options.getHref ?? (() => window.location.href);
  // A slow provider read must leave the controller able to submit safely.
  // Its eventual result cannot become a baseline or confirmation afterward.
  const readVerifiedPicks = async (): Promise<VerifiedPickLog | null> => {
    const log = await readPickLog();
    if (log) {
      runtime.lastLog = log;
      runtime.remaining = unloggedCandidates(log.picks, runtime.queue);
    }
    lastRead = { log, at: Date.now() };
    return log;
  };
  const readPickLog = async (): Promise<VerifiedPickLog | null> => {
    if (!options.readPicks) return null;
    const result = await Promise.race([
      options.readPicks().catch(() => null),
      wait(1500).then(() => null),
    ]);
    if (!result?.readSucceeded ||
        autoDraftRoomIdentity(result.roomUrl, provider) !== runtime.roomIdentity) return null;
    const taken = new Set(result.picks.map((pick) => pick.pickNumber));
    if (taken.size !== result.picks.length) return null;
    let nextPick = 1;
    while (taken.has(nextPick)) nextPick += 1;
    return { picks: result.picks, nextPick };
  };
  /** Reuses the last read, failed or not, until it is maxAgeMs old. */
  const readRecentPicks = async (maxAgeMs: number): Promise<VerifiedPickLog | null> =>
    lastRead && Date.now() - lastRead.at < maxAgeMs ? lastRead.log : readVerifiedPicks();

  const emit = (
    phase: AutoDraftPhase,
    message: string,
    candidate?: AutoDraftCandidate
  ): AutoDraftStatus => {
    const status = createStatus(runtime, phase, message, candidate);
    if (phase !== lastPhase || message !== lastMessage) {
      lastPhase = phase;
      lastMessage = message;
      publish(status);
    }
    return status;
  };

  const tick = async (): Promise<void> => {
    if (!runtime.armed) return;
    if (!checkRoom()) return;
    if (runtime.working) return;
    // Chat lines and team names are part of this text, so it only prompts a
    // look at the pick log. The log decides the turn, the round, and the end.
    const pageText = visiblePageText();
    const onClock = pageSaysUserIsOnClock(pageText);
    const stopped = pageSaysDraftStopped(pageText);
    // Unlike the text, an enabled draft button cannot come from a chat line. It
    // settles the turn only where the log cannot, which is while the log is
    // down and at pick 1, when an empty log looks the same before the start.
    const buttons = onClock ? draftButtonsEnabled(runtime.remaining) : null;
    const slot = runtime.slotContext;
    const logDecides = () => slot !== null && runtime.turnPick !== null && runtime.turnPick > 1 &&
      getDraftTeamForPick(runtime.turnPick, slot.teams, slot.draftOrder) === slot.userTeam;

    if (!onClock) {
      runtime.turnStartedAt = null;
      runtime.turnPick = null;
      runtime.acted = null;
      runtime.pageOpen = false;
      runtime.probe = { waitMs: 0, nextAt: 0 };
      if (!stopped) {
        emit("waiting", "Armed and waiting for your turn.");
        return;
      }
    } else {
      if (buttons === true && !runtime.pageOpen) {
        // The buttons just opened, so unless the log already named this turn the safety delay runs from here.
        if (!logDecides()) runtime.turnStartedAt = Date.now();
        runtime.probe = { waitMs: 0, nextAt: 0 };
      }
      runtime.pageOpen = buttons === true;
      runtime.turnStartedAt ??= Date.now();
      if (buttons === true) {
        if (!findSearchInput()?.value) runtime.listShowedOpen = true;
        if (runtime.closedSince !== null && Date.now() - runtime.closedSince < TURN_OVER_MS) runtime.closedSince = null;
      } else if (runtime.acted && (buttons === false || (runtime.listShowedOpen && !findSearchInput()?.value))) {
        // No buttons at all counts only on a list that showed them before, since some lists fill on a search.
        runtime.closedSince ??= Date.now();
      }
      // Closed buttons on an unsettled turn let the log be read early, since it may not be readable later.
      if ((buttons !== false || logDecides()) && Date.now() - runtime.turnStartedAt < runtime.pickDelayMs) {
        // Later delays in the same stretch belong to a pick the log has not been read for yet.
        if (runtime.turnPick === null && lastPhase !== "error") {
          emit("waiting", "Your turn was detected. Waiting for the safety delay.");
        }
        return;
      }
    }

    runtime.working = true;
    const generation = runtime.generation;
    const live = runtime.live;
    let turnPick: number | null = null;
    let searched = false;
    let found = false;
    let clicked = false;
    const ensureActive = () => {
      if (runtime.generation !== generation || !runtime.armed || !checkRoom()) {
        throw new UncertainPlayerError("the armed draft room changed");
      }
      if (!pageSaysUserIsOnClock()) {
        throw new UncertainPlayerError("the provider no longer says it is your turn");
      }
    };
    try {
      const log = await readRecentPicks(onClock ? TURN_READ_INTERVAL_MS : ENDED_READ_INTERVAL_MS);
      if (runtime.generation !== generation || !runtime.armed || !checkRoom()) return;

      if (stopped && log && slot && log.nextPick > slot.teams * runtime.rounds) {
        runtime.armed = false;
        emit("stopped", "The draft ended, so the controller disarmed itself.");
        return;
      }
      if (!onClock) {
        emit("waiting", log && slot
          ? "Armed and waiting for your turn."
          : "The page says the draft ended, but the pick log cannot confirm it. Still armed.");
        return;
      }

      if (log) {
        turnPick = log.nextPick;
        if (runtime.turnPick !== turnPick) {
          // The text was already up when the log moved, so this pick gets its own safety delay.
          if (runtime.turnPick !== null) runtime.turnStartedAt = Date.now();
          runtime.turnPick = turnPick;
          runtime.probe = { waitMs: 0, nextAt: 0 };
        }
        const blind = runtime.acted?.pick === null ? runtime.acted.candidate : null;
        if (blind) {
          // The log is back. Either it holds that submission or this pick is still the same turn.
          runtime.acted = log.picks.some((pick) => pickMatchesCandidate(pick, blind))
            ? null
            : { pick: turnPick, candidate: blind, at: runtime.acted?.at ?? Date.now() };
        }
        if (slot && getDraftTeamForPick(turnPick, slot.teams, slot.draftOrder) !== slot.userTeam) {
          if (lastPhase !== "submitted" && lastPhase !== "confirmed") {
            emit("waiting", `The page says it is your turn, but the pick log puts pick ${turnPick} in another draft slot. Holding.`);
          }
          return;
        }
        // The status published when the controller acted (or failed) still
        // stands until the log moves on, so there is nothing new to say.
        if (runtime.acted?.pick === turnPick) return;
        const pending = live ? runtime.acted : null;
        if (pending?.candidate && Date.now() - pending.at < PICK_SETTLE_MS &&
            !log.picks.some((pick) => pickMatchesCandidate(pick, pending.candidate!))) return;
      } else {
        // With no pick number, the turn acted on is over once the draft buttons have stayed away.
        if (runtime.acted && (runtime.closedSince === null || Date.now() - runtime.closedSince < TURN_OVER_MS)) return;
        runtime.acted = null;
        if (runtime.turnPick !== null) {
          // The log was readable a moment ago, so one failed read is retried before the page text is enough.
          runtime.turnPick = null;
          runtime.turnStartedAt = Date.now();
          lastRead = null;
          return;
        }
      }
      if (Date.now() - (runtime.turnStartedAt ?? 0) < runtime.pickDelayMs) {
        emit("waiting", "Your turn was detected. Waiting for the safety delay.");
        return;
      }

      if (!logDecides() && buttons !== true) {
        const tooSoon = Date.now() < runtime.probe.nextAt;
        // Nobody has been drafted at pick 1, so disabled buttons there mean the draft has not started.
        if (buttons === false && (log || tooSoon)) {
          emit("waiting", "The page says it is your turn, but its draft buttons are disabled. Holding.");
          return;
        }
        if (tooSoon) return;
      }

      // The log names every pick before this one. When it is down, the last
      // good read and this controller's own clicks since then stand in for it.
      // ponytail: that count misses picks made by hand or by autopick while
      // the log is down, which holds K and DST back, and a click the provider
      // refused counts until the log returns.
      const known = runtime.lastLog;
      const own = slot && known
        ? known.picks.filter((pick) => getDraftTeamForPick(pick.pickNumber, slot.teams, slot.draftOrder) === slot.userTeam)
        : [];
      if (log && slot) runtime.submitted = [];
      const unlogged = runtime.submitted.filter((candidate) =>
        !slot || !known?.picks.some((pick) => pickMatchesCandidate(pick, candidate))
      );
      const round = turnPick !== null && slot
        ? getDraftRoundForPick(turnPick, slot.teams)
        : own.filter((pick) => pick.pickNumber < (known?.nextPick ?? 1)).length + unlogged.length + 1;
      const eligible = runtime.remaining.filter((candidate) =>
        isCandidateEligible(candidate, round, [...own, ...unlogged], runtime.positionLimits, runtime.roundRules)
      );
      const open = await pageOffersDraft(runtime.remaining, eligible, ensureActive);
      if (!logDecides()) {
        if (!open) {
          const waitMs = Math.max(runtime.probe.waitMs, runtime.pickDelayMs) * 4;
          runtime.probe = { waitMs, nextAt: Date.now() + waitMs };
          throw new UncertainPlayerError("no enabled draft button was found for a ranked player");
        }
        if (buttons !== true && runtime.probe.waitMs > 0) {
          // An earlier look found nothing, so the turn has only just opened and gets its safety delay.
          runtime.probe = { waitMs: 0, nextAt: 0 };
          runtime.turnStartedAt = Date.now();
          emit("waiting", "Your turn was detected. Waiting for the safety delay.");
          return;
        }
      }
      searched = true;
      emit("searching", "Checking the ranked queue for an available player.");
      const match = await findAvailableCandidate(eligible, ensureActive, open, log !== null);
      found = match !== null;
      ensureActive();

      if (!match) {
        throw new UncertainPlayerError("no ranked player could be matched with confidence");
      }

      if (!live) {
        runtime.acted = { pick: turnPick, candidate: match.candidate, at: Date.now() };
        runtime.closedSince = null;
        emit(
          "dry-run",
          `Dry run would draft ${match.candidate.name}.`,
          match.candidate
        );
        return;
      }

      ensureActive();
      // A pre-existing dialog is uncertain; it may belong to a manual selection.
      if (Array.from(document.querySelectorAll("[role='dialog'], [aria-modal='true']")).some(isVisible)) {
        throw new UncertainPlayerError("a dialog is already open before selecting the player");
      }
      // Read immediately before the click unless the turn was read just now. A
      // failed log cannot establish which pick belongs to this turn.
      const observed = await readRecentPicks(250);
      ensureActive();
      if (observed && observed.nextPick !== turnPick) {
        throw new UncertainPlayerError("the pick log moved while the player was being found");
      }
      if (observed?.picks.some((pick) => pickMatchesCandidate(pick, match.candidate))) {
        throw new UncertainPlayerError("the provider log already records the selected player");
      }
      clickElement(match.action, ensureActive, () => {
        // A manual dialog can open during the provider read or scrolling.
        if (Array.from(document.querySelectorAll("[role='dialog'], [aria-modal='true']")).some(isVisible)) {
          throw new UncertainPlayerError("a dialog opened before selecting the player");
        }
        const current = findDraftControl(match.candidate, collectRows());
        if (!current || current === "ambiguous" || current.action !== match.action) {
          throw new UncertainPlayerError("the selected player changed before it could be clicked");
        }
      });
      clicked = true;
      if (!runtime.submitted.includes(match.candidate)) runtime.submitted.push(match.candidate);
      runtime.acted = { pick: turnPick, candidate: match.candidate, at: Date.now() };
      runtime.closedSince = null;
      await wait(350);
      if (runtime.generation !== generation || !runtime.armed || !checkRoom()) return;
      const confirmation = findConfirmationButton(match.candidate, runtime.queue);
      if (confirmation && confirmation !== match.action) {
        ensureActive();
        clickElement(confirmation, ensureActive, () => {
          if (findConfirmationButton(match.candidate, runtime.queue) !== confirmation) {
            throw new UncertainPlayerError("the confirmation changed before it could be clicked");
          }
        });
      }
      emit(
        "submitted",
        `${match.candidate.name} was submitted. Waiting for the provider pick log.`,
        match.candidate
      );
      // A button click is only a submission attempt. Count a pick once the
      // existing read-only sync reports a new matching provider pick.
      if (observed && slot) {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const synced = await readVerifiedPicks();
          if (runtime.generation !== generation || !runtime.armed || !checkRoom()) return;
          const recorded = synced?.picks.filter((pick) => pick.pickNumber === turnPick && pickMatchesCandidate(pick, match.candidate));
          if (recorded?.length === 1) {
            emit("confirmed", `${match.candidate.name} was recorded in the provider pick log.`, match.candidate);
            return;
          }
          if (attempt < 2) {
            await wait(900);
            if (runtime.generation !== generation || !runtime.armed || !checkRoom()) return;
          }
        }
      }
    } catch (error) {
      if (runtime.generation !== generation || !runtime.armed) return;
      if (!clicked) {
        // With no pick number the prompt may have been chat, and with no player
        // found the page may still open, so the attempt repeats after another delay.
        if (turnPick === null || !found) runtime.turnStartedAt = Date.now();
        else {
          runtime.acted = { pick: turnPick, candidate: null, at: Date.now() };
          runtime.closedSince = null;
        }
      }
      emit(
        "error",
        error instanceof UncertainPlayerError
          ? `The controller stopped this turn because ${error.message}. The provider autopick will take over.`
          : error instanceof Error
            ? `The controller stopped this turn because ${error.message}`
            : "The controller stopped this turn after an unknown page error."
      );
    } finally {
      // A name left in the search box would hide the buttons the next look depends on.
      if (searched && runtime.generation === generation && runtime.armed) clearSearch();
      runtime.working = false;
    }
  };

  const checkRoom = (): boolean => {
    if (runtime.roomIdentity && autoDraftRoomIdentity(getHref(), provider) === runtime.roomIdentity) return true;
    runtime.armed = false;
    runtime.live = false;
    runtime.generation += 1;
    emit("stopped", "The draft room changed, so the controller disarmed itself.");
    return false;
  };

  const handleCommand = async (
    command: AutoDraftCommand
  ): Promise<AutoDraftStatus> => {
    if (command.provider !== provider) {
      return emit("error", "The open tab does not match the selected provider.");
    }

    runtime.generation += 1;
    if (command.type === "FANTASY_AUTODRAFT_DISARM") {
      runtime.armed = false;
      runtime.live = false;
      runtime.queue = [];
      runtime.turnStartedAt = null;
      runtime.turnPick = null;
      runtime.acted = null;
      return emit("stopped", "Autodraft is off for this tab.");
    }

    const queue = Array.isArray(command.queue) ? command.queue : [];
    if (queue.length === 0) {
      return emit("error", "The controller did not receive a ranked queue.");
    }

    const identity = autoDraftRoomIdentity(command.roomUrl, provider);
    if (!identity || identity !== autoDraftRoomIdentity(getHref(), provider)) {
      runtime.armed = false;
      runtime.live = false;
      return emit("error", "Open the matching draft room before arming autodraft.");
    }
    runtime.listShowedOpen = false;
    runtime.pageOpen = false;
    runtime.probe = { waitMs: 0, nextAt: 0 };
    if (runtime.roomIdentity !== identity) {
      runtime.lastLog = null;
      runtime.submitted = [];
    }
    runtime.roomIdentity = identity;

    runtime.armed = true;
    runtime.live = command.live === true;
    runtime.queue = queue;
    runtime.remaining = unloggedCandidates(runtime.lastLog?.picks ?? [], queue);
    runtime.rounds = Number.isInteger(command.rounds) && Number(command.rounds) > 0
      ? Number(command.rounds)
      : Number.POSITIVE_INFINITY;
    runtime.slotContext = Number.isInteger(command.teams) && Number(command.teams) >= 2 &&
      Number.isInteger(command.userTeam) && Number(command.userTeam) >= 1 &&
      Number(command.userTeam) <= Number(command.teams) &&
      (command.draftOrder === "snake" || command.draftOrder === "linear")
      ? { teams: Number(command.teams), userTeam: Number(command.userTeam), draftOrder: command.draftOrder }
      : null;
    runtime.positionLimits = Array.isArray(command.positionLimits) ? command.positionLimits : [];
    runtime.roundRules = Array.isArray(command.roundRules) ? command.roundRules : [];
    runtime.pickDelayMs = Math.max(1000, Math.min(15000, command.pickDelayMs ?? 2500));
    runtime.turnStartedAt = null;
    runtime.turnPick = null;
    runtime.acted = null;
    lastRead = null;
    return emit(
      "armed",
      runtime.live
        ? `Live autodraft is armed with ${queue.length} ranked players.`
        : `Dry run is armed with ${queue.length} ranked players.`
    );
  };

  intervalId = window.setInterval(() => {
    void tick();
  }, 900);
  emit("ready", "The draft controller is ready in this tab.");

  return {
    handleCommand,
    stop: () => {
      if (intervalId !== null) window.clearInterval(intervalId);
      intervalId = null;
      runtime.armed = false;
      runtime.generation += 1;
    },
  };
}
