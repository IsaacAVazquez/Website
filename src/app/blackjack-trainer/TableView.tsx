"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cardValue, createShoe, handTotal, isNatural, type Card } from "@/lib/blackjack/cards";
import {
  formatUnits,
  recordDecision,
  recordResults,
  type BlackjackProgress,
} from "@/lib/blackjack/progress";
import {
  allowedActions,
  applyAction,
  bestAction,
  dealRound,
  describeSituation,
  needsShuffle,
  roundUnits,
  type HandResult,
  type PlayerHand,
  type RoundState,
} from "@/lib/blackjack/round";
import { ACTION_LABEL, type PlayerAction } from "@/lib/blackjack/strategy";
import { payoutLabel, type TableRules } from "@/lib/blackjack/tableRules";
import { isSecondPress } from "@/lib/doublePress";
import { PlayingCard } from "./PlayingCard";

interface Verdict {
  correct: boolean;
  text: string;
  /** An extra line for a play worth a remark. Listed in docs/EASTER_EGGS.md. */
  note?: string;
}

const SPLIT_TENS_NOTE =
  "Splitting tens gets a look from everyone at the table, and I'd have kept the 20.";

interface SessionTally {
  decisions: number;
  correct: number;
  units: number;
}

const ACTION_KEYS: { action: PlayerAction; key: string }[] = [
  { action: "hit", key: "H" },
  { action: "stand", key: "S" },
  { action: "double", key: "D" },
  { action: "split", key: "P" },
  { action: "surrender", key: "R" },
];

const CHOSE: Record<PlayerAction, string> = {
  hit: "hit",
  stand: "stood",
  double: "doubled",
  split: "split",
  surrender: "surrendered",
};

function verdictFor(situation: string, chose: PlayerAction, best: PlayerAction): Verdict {
  if (chose === best) {
    return { correct: true, text: `Correct. ${situation} is a ${best}.` };
  }
  return { correct: false, text: `${situation} is a ${best}, and you ${CHOSE[chose]}.` };
}

function resultSentence(hand: PlayerHand, result: HandResult, dealer: readonly Card[], rules: TableRules): string {
  const player = handTotal(hand.cards).total;
  const dealerTotal = handTotal(dealer).total;
  switch (result.outcome) {
    case "blackjack":
      return `Blackjack, paid ${payoutLabel(rules)}`;
    case "bust":
      return `Bust with ${player}`;
    case "surrender":
      return "Surrendered for half the bet";
    case "push":
      return `Push at ${player}`;
    case "win":
      return dealerTotal > 21 ? `Win, the dealer busted with ${dealerTotal}` : `Win, ${player} against ${dealerTotal}`;
    case "loss":
      return isNatural(dealer) ? "Loss, the dealer had blackjack" : `Loss, ${player} against ${dealerTotal}`;
  }
}

function totalLabel(cards: readonly Card[]): string {
  const { total, soft } = handTotal(cards);
  return soft && total < 21 ? `Soft ${total}` : String(total);
}

export function TableView({
  rules,
  update,
  shuffleShoe = createShoe,
}: {
  rules: TableRules;
  update: (updater: (current: BlackjackProgress) => BlackjackProgress) => void;
  /** Injected by tests to deal a known shoe. */
  shuffleShoe?: (decks: number) => Card[];
}) {
  const [round, setRound] = useState<RoundState | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [hintShown, setHintShown] = useState(false);
  const [session, setSession] = useState<SessionTally>({ decisions: 0, correct: 0, units: 0 });

  // A round dealt under another table's rules is put away when the table changes.
  const current = round && round.rules.id === rules.id ? round : null;
  const playing = current?.phase === "player";
  const allowed = current ? allowedActions(current) : [];
  const best = current ? bestAction(current) : null;

  // Dealing and settling swap or disable the buttons in the action row, so when
  // focus was in the row it moves to the first one that can be pressed. A press
  // that never took focus leaves it on the table, where the keys are heard.
  const tableRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const focusWasInRow = useRef(false);
  const noteFocus = () => {
    focusWasInRow.current = actionsRef.current?.contains(document.activeElement) ?? false;
  };
  useEffect(() => {
    const row = actionsRef.current;
    const table = tableRef.current;
    if (!round || !row || !table) return;
    if (!focusWasInRow.current) {
      if (!table.contains(document.activeElement)) table.focus({ preventScroll: true });
      return;
    }
    focusWasInRow.current = false;
    if (!row.contains(document.activeElement) || document.activeElement?.matches(":disabled")) {
      row.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    }
  }, [round]);

  function deal() {
    if (playing) return;
    noteFocus();
    const carried = current?.shoe ?? [];
    const shoe = needsShuffle(carried, rules) ? shuffleShoe(rules.decks) : carried;
    const next = dealRound(shoe, rules);
    if (next.results) {
      const results = next.results;
      update((progress) => recordResults(progress, results));
      setSession((tally) => ({ ...tally, units: tally.units + roundUnits(next) }));
    }
    setRound(next);
    setVerdict(null);
    setHintShown(false);
  }

  function act(action: PlayerAction) {
    if (!current || !best || !allowed.includes(action)) return;
    noteFocus();
    const decision = { situation: describeSituation(current), chose: action, best };
    const next = applyAction(current, action);
    const results = next.results;
    update((progress) => {
      const graded = recordDecision(progress, decision);
      return results ? recordResults(graded, results) : graded;
    });
    setSession((tally) => ({
      decisions: tally.decisions + 1,
      correct: tally.correct + (action === best ? 1 : 0),
      units: tally.units + roundUnits(next),
    }));
    const splitTens =
      action === "split" && current.hands[current.active].cards.every((card) => cardValue(card) === 10);
    setVerdict({
      ...verdictFor(decision.situation, action, best),
      ...(splitTens ? { note: SPLIT_TENS_NOTE } : null),
    });
    setRound(next);
    setHintShown(false);
  }

  // Heard on the table alone, so a letter typed or spoken anywhere else on the page plays nothing.
  function onKeyDown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // A held key plays once, so a slow press can't play on past a card nobody has read.
    if (event.repeat) return;
    const key = event.key.toUpperCase();
    if (key === "N" && !playing) {
      event.preventDefault();
      deal();
      return;
    }
    if (!playing) return;
    if (key === "?") {
      event.preventDefault();
      setHintShown((shown) => !shown);
      return;
    }
    const match = ACTION_KEYS.find((entry) => entry.key === key);
    if (match && allowed.includes(match.action)) {
      event.preventDefault();
      act(match.action);
    }
  }

  const dealerCards = current?.dealer ?? [];
  const dealerReadout = !current
    ? ""
    : playing
      ? String(cardValue(dealerCards[0]))
      : totalLabel(dealerCards);
  const settledUnits = current && !playing ? roundUnits(current) : 0;

  return (
    <div
      ref={tableRef}
      className="bj-table"
      role="group"
      aria-label="Blackjack table"
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <section className="bj-seat" aria-label="Dealer">
        <p className="bj-seat-label">
          Dealer
          {current ? <span className="bj-total">{dealerReadout}</span> : null}
        </p>
        <div className="bj-cards">
          {current ? (
            dealerCards.map((card, index) => (
              <PlayingCard key={index} card={playing && index === 1 ? null : card} />
            ))
          ) : (
            <>
              <PlayingCard card={null} />
              <PlayingCard card={null} />
            </>
          )}
        </div>
      </section>

      <section className="bj-seat" aria-label="Your hand">
        <div className="bj-hands">
          {current ? (
            current.hands.map((hand, index) => (
              <div
                key={index}
                className="bj-hand"
                data-active={playing && index === current.active ? "true" : undefined}
              >
                <p className="bj-seat-label">
                  {current.hands.length > 1 ? `Hand ${index + 1}` : "You"}
                  <span className="bj-total">{totalLabel(hand.cards)}</span>
                  {hand.bet === 2 ? <span className="bj-tag">Doubled</span> : null}
                </p>
                <div className="bj-cards">
                  {hand.cards.map((card, cardIndex) => (
                    <PlayingCard key={cardIndex} card={card} />
                  ))}
                </div>
              </div>
            ))
          ) : (
            <div className="bj-hand">
              <p className="bj-seat-label">You</p>
              <p className="bj-prompt">
                Deal a hand to start. Every decision is graded against basic strategy for this table.
              </p>
            </div>
          )}
        </div>
      </section>

      <div className="bj-status" role="status" aria-live="polite">
        {verdict ? (
          <p className="bj-verdict" data-correct={verdict.correct ? "true" : "false"}>
            {verdict.text}
          </p>
        ) : null}
        {verdict?.note ? <p className="bj-hint">{verdict.note}</p> : null}
        {playing ? (
          // The cards are read off the seats on screen, so this line is only spoken.
          <p className="sr-only">
            {current.hands.length > 1 ? `Hand ${current.active + 1}. ` : ""}You have{" "}
            {totalLabel(current.hands[current.active].cards).toLowerCase()}, the dealer shows {dealerReadout}.
          </p>
        ) : null}
        {current && current.results ? (
          <p className="bj-result">
            {current.hands
              .map((hand, index) => {
                const sentence = resultSentence(hand, current.results![index], current.dealer, rules);
                return current.hands.length > 1 ? `Hand ${index + 1}, ${sentence.toLowerCase()}` : sentence;
              })
              .join(". ")}
            . Net {formatUnits(settledUnits)} {Math.abs(settledUnits) === 1 ? "unit" : "units"}.
          </p>
        ) : null}
        {playing && hintShown && best ? (
          <p className="bj-hint">Basic strategy here is to {best}.</p>
        ) : null}
      </div>

      <div className="bj-actions" ref={actionsRef}>
        {playing ? (
          <>
            {ACTION_KEYS.map(({ action, key }) => (
              <button
                key={action}
                type="button"
                className="c97-btn"
                disabled={!allowed.includes(action)}
                aria-keyshortcuts={key}
                onClick={() => act(action)}
              >
                {ACTION_LABEL[action]}
                <span className="bj-key" aria-hidden="true">
                  {key}
                </span>
              </button>
            ))}
            <button
              type="button"
              className="c97-btn-ghost bj-ghost"
              aria-pressed={hintShown}
              aria-keyshortcuts="?"
              onClick={() => setHintShown((shown) => !shown)}
            >
              {hintShown ? "Hide the play" : "Show the play"}
              {/* The button's underline runs into a flex item but not into an inline block inside one. */}
              <span aria-hidden="true">
                <span className="bj-key">?</span>
              </span>
            </button>
          </>
        ) : (
          <button
            type="button"
            className="c97-btn"
            aria-keyshortcuts="N"
            onClick={(event) => {
              // A quick run of presses on the last play ends here, before its result has been read.
              if (!isSecondPress(event)) deal();
            }}
          >
            {current ? "Deal next hand" : "Deal a hand"}
            <span className="bj-key" aria-hidden="true">
              N
            </span>
          </button>
        )}
      </div>

      <p className="bj-session">
        {session.decisions === 0
          ? "No decisions graded yet this visit."
          : `${session.correct} of ${session.decisions} ${session.decisions === 1 ? "decision" : "decisions"} correct this visit, net ${formatUnits(session.units)} ${Math.abs(session.units) === 1 ? "unit" : "units"}.`}
        {current ? ` ${current.shoe.length} cards left in the shoe.` : ""}
      </p>
      <p className="bj-session bj-keys">
        The letters and the ? on the buttons are keys too. They work once you click the table or tab into it, and an
        outline shows they&apos;re on.
      </p>
    </div>
  );
}
