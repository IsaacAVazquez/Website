"use client";

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createShoe, type Card } from "@/lib/blackjack/cards";
import {
  COUNTING_SYSTEMS,
  formatCount,
  getCountingSystem,
  runningCount,
  type CountingSystem,
} from "@/lib/blackjack/counting";
import { recordCountCheck, type BlackjackProgress } from "@/lib/blackjack/progress";
import { isSecondPress } from "@/lib/doublePress";
import { PlayingCard } from "./PlayingCard";

const PACES: readonly { id: string; label: string; ms: number | null }[] = [
  { id: "manual", label: "One card at a time", ms: null },
  { id: "slow", label: "A card every 2 seconds", ms: 2000 },
  { id: "medium", label: "A card every second", ms: 1000 },
  { id: "fast", label: "Two cards a second", ms: 500 },
];

interface Check {
  correct: boolean;
  text: string;
}

export function CountingView({
  update,
  shuffleDeck = () => createShoe(1),
}: {
  update: (updater: (current: BlackjackProgress) => BlackjackProgress) => void;
  /** Injected by tests to deal a known deck. */
  shuffleDeck?: () => Card[];
}) {
  const ids = useId();
  const [system, setSystem] = useState<CountingSystem>(COUNTING_SYSTEMS[0]);
  const [paceId, setPaceId] = useState("manual");
  const [deck, setDeck] = useState<Card[] | null>(null);
  /** Cards shown so far, the current one included. */
  const [shown, setShown] = useState(0);
  // The field keeps what was typed, since the minus of -5 arrives before there is a number to hold.
  const [typed, setTyped] = useState("0");
  const guess = Math.max(-52, Math.min(52, Math.round(Number(typed))));
  const pressing = useRef(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [tally, setTally] = useState({ checks: 0, correct: 0 });
  // Start counting and the last Next card leave the page with their own press, so each hands focus on.
  const subtractRef = useRef<HTMLButtonElement>(null);
  const checkRef = useRef<HTMLButtonElement>(null);

  const pace = PACES.find((entry) => entry.id === paceId) ?? PACES[0];
  const running = deck !== null && shown < deck.length;
  const finished = deck !== null && shown >= deck.length;
  const actual = deck ? runningCount(deck.slice(0, shown), system) : 0;

  function start() {
    setDeck(shuffleDeck());
    setShown(1);
    setTyped("0");
    setCheck(null);
    setTally({ checks: 0, correct: 0 });
  }

  function stop() {
    setDeck(null);
    setShown(0);
    setCheck(null);
  }

  function next() {
    if (!deck) return;
    if (shown + 1 >= deck.length) checkRef.current?.focus();
    setShown((count) => Math.min(count + 1, deck.length));
  }

  function checkCount() {
    if (!deck) return;
    const correct = guess === actual;
    setCheck({
      correct,
      text: correct
        ? `Correct, the running count is ${formatCount(actual)}.`
        : `The running count is ${formatCount(actual)}, and you had ${formatCount(guess)}.`,
    });
    setTally((current) => ({ checks: current.checks + 1, correct: current.correct + (correct ? 1 : 0) }));
    update((progress) => recordCountCheck(progress, correct));
    // The drill carries on from the true count, so one slip does not fail every later check.
    setTyped(String(actual));
  }

  useEffect(() => {
    if (!running || pace.ms === null || !deck) return;
    const timer = window.setTimeout(() => {
      setShown((count) => Math.min(count + 1, deck.length));
    }, pace.ms);
    return () => window.clearTimeout(timer);
  }, [running, pace.ms, deck, shown]);

  const card = deck && shown > 0 ? deck[Math.min(shown, deck.length) - 1] : null;

  return (
    <div className="bj-counting">
      <div className="bj-counting-setup">
        <div className="bj-control">
          <label htmlFor={`${ids}-system`}>Counting system</label>
          <select
            id={`${ids}-system`}
            className="c97-field"
            value={system.id}
            onChange={(event) => {
              setSystem(getCountingSystem(event.target.value));
              stop();
            }}
          >
            {COUNTING_SYSTEMS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </div>
        <div className="bj-control">
          <label htmlFor={`${ids}-pace`}>Pace</label>
          <select
            id={`${ids}-pace`}
            className="c97-field"
            value={paceId}
            onChange={(event) => setPaceId(event.target.value)}
          >
            {PACES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="bj-note">{system.description}</p>
      <ul className="bj-tags" aria-label={`${system.name} card tags`}>
        {system.groups.map((group) => (
          <li key={group.cards}>
            <span className="bj-tag-value">{formatCount(group.tag)}</span>
            {group.cards}
          </li>
        ))}
      </ul>

      <div className="bj-drill">
        <div className="bj-drill-card">
          <PlayingCard card={card} large />
          <p className="bj-seat-label" aria-live="off">
            {deck ? `Card ${Math.min(shown, deck.length)} of ${deck.length}` : "One deck, 52 cards"}
          </p>
        </div>

        <div className="bj-drill-controls">
          {deck ? (
            <>
              <div className="bj-guess">
                <label htmlFor={`${ids}-guess`}>Your running count</label>
                <div className="bj-guess-row">
                  <button
                    ref={subtractRef}
                    type="button"
                    className="c97-btn bj-step"
                    aria-label="Subtract one"
                    onClick={() => setTyped(String(Math.max(-52, guess - 1)))}
                  >
                    −
                  </button>
                  <input
                    id={`${ids}-guess`}
                    className="c97-field bj-guess-input"
                    type="number"
                    step={1}
                    min={-52}
                    max={52}
                    value={typed}
                    // Typing replaces the count, since a caret left after the 0 is where a minus can't go. A press
                    // selects when it ends, because Safari's engine clears a selection made as the mouse goes down.
                    onMouseDown={() => {
                      pressing.current = true;
                    }}
                    onFocus={(event) => {
                      if (!pressing.current) event.currentTarget.select();
                    }}
                    onClick={(event) => {
                      pressing.current = false;
                      event.currentTarget.select();
                    }}
                    onChange={(event) => setTyped(event.target.value)}
                    onBlur={() => {
                      pressing.current = false;
                      setTyped(String(guess));
                    }}
                  />
                  <button
                    type="button"
                    className="c97-btn bj-step"
                    aria-label="Add one"
                    onClick={() => setTyped(String(Math.min(52, guess + 1)))}
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="bj-actions">
                <button ref={checkRef} type="button" className="c97-btn" onClick={checkCount}>
                  Check count
                </button>
                {pace.ms === null && running ? (
                  <button type="button" className="c97-btn" onClick={next}>
                    Next card
                  </button>
                ) : null}
                <button
                  type="button"
                  className="c97-btn-ghost bj-ghost"
                  // It takes the last Next card's place, so a quick run of presses there would wipe the deck.
                  onClick={(event) => {
                    if (!isSecondPress(event)) start();
                  }}
                >
                  Start over
                </button>
              </div>
            </>
          ) : (
            <div className="bj-actions">
              <button
                type="button"
                className="c97-btn"
                onClick={() => {
                  flushSync(start);
                  subtractRef.current?.focus();
                }}
              >
                Start counting
              </button>
            </div>
          )}

          <div className="bj-status" role="status" aria-live="polite">
            {check ? (
              <p className="bj-verdict" data-correct={check.correct ? "true" : "false"}>
                {check.text}
              </p>
            ) : null}
            {finished ? (
              <p className="bj-result">
                That is the whole deck, and the count ends at {formatCount(actual)}
                {system.balanced ? ", where a balanced count always ends." : ", four above where it started."}
              </p>
            ) : null}
            {tally.checks > 0 ? (
              <p className="bj-session">
                {tally.correct} of {tally.checks} checks correct this deck.
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
