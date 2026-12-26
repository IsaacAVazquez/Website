"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { FollowPicker, ProjectWorkspace } from "@/components/ProjectWorkspace";
import { StorageNotice } from "@/components/StorageNotice";
import { ConfirmRemove } from "@/components/ui/ConfirmRemove";
import { useBrowserRecord } from "@/hooks/useBrowserRecord";
import { useStatusLine } from "@/hooks/useStatusLine";
import { formatLongUtcDate } from "@/lib/date-formatters";
import { ignoreSecondPress } from "@/lib/doublePress";
import {
  isSourceUrl,
  parseFollowedIds,
  toggleFollowedId,
} from "@/lib/personalFollowing";
import { formatCurrency } from "@/lib/retirement/format";
import { prefixedId } from "@/lib/utils";
import type { TechStartup, TechStartupSnapshot } from "@/types/techStartup";
import {
  appendResearchRound,
  COMPANY_RESEARCH_KEY,
  FOLLOWED_COMPANIES_KEY,
  parseCompanyResearch,
  type CompanyResearchRecord,
} from "./companyResearch";

const money = (value: number | null) =>
  value === null ? "Amount undisclosed" : formatCurrency(value);

/** What is typed for a company and not saved yet. */
type ResearchDraft = Partial<
  Record<"notes" | "stage" | "date" | "amount" | "source", string>
>;

export function CompanyResearch({
  snapshot,
}: {
  snapshot: TechStartupSnapshot;
}) {
  const followed = useBrowserRecord(FOLLOWED_COMPANIES_KEY, parseFollowedIds);
  const research = useBrowserRecord(COMPANY_RESEARCH_KEY, parseCompanyResearch);
  const storage = followed.status === "memory-only" ? followed.status : research.status;
  const [activeId, setActiveId] = useState("");
  // Kept here by company, since the form is built again for each one that is opened.
  const [drafts, setDrafts] = useState<Record<string, ResearchDraft>>({});
  const companies = snapshot.startups.filter((company) =>
    followed.value.includes(company.id),
  );
  const active =
    companies.find((company) => company.id === activeId) ?? companies[0];
  return (
    <ProjectWorkspace
      id="company-research"
      title="Your company research"
      description={`Follow up to 20 companies, keep notes, and collect dated funding announcements with source links.${storage === "memory-only" ? "" : " Your research stays in this browser."}`}
    >
      <FollowPicker
        label="Follow a company"
        options={snapshot.startups}
        ids={followed.value}
        onToggle={(id) =>
          followed.update((latest) => toggleFollowedId(latest, id))
        }
      />
      {active ? (
        <>
          <label className="pw-field">
            Research company
            <select
              aria-label="Research company"
              value={active.id}
              onChange={(event) => setActiveId(event.target.value)}
            >
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>
          <CompanyResearchForm
            key={active.id}
            company={active}
            record={research.value.find((item) => item.id === active.id)}
            update={research.update}
            draft={drafts[active.id] ?? {}}
            onDraft={(typed) =>
              setDrafts((all) => ({
                ...all,
                [active.id]: { ...all[active.id], ...typed },
              }))
            }
          />
          <p className="pw-note">
            The catalog round uses the catalog&apos;s {formatLongUtcDate(snapshot.asOf)} review.
            Additional rounds and their source links are entered by you and are
            personal research.
          </p>
        </>
      ) : null}
      <StorageNotice status={storage} />
    </ProjectWorkspace>
  );
}

function CompanyResearchForm({
  company,
  record,
  update,
  draft,
  onDraft,
}: {
  company: TechStartup;
  record?: CompanyResearchRecord;
  update: (
    edit: (latest: CompanyResearchRecord[]) => CompanyResearchRecord[],
  ) => CompanyResearchRecord[];
  draft: ResearchDraft;
  onDraft: (typed: ResearchDraft) => void;
}) {
  const notes = draft.notes ?? record?.notes ?? "";
  const roundField = (name: keyof ResearchDraft) => ({
    name,
    value: draft[name] ?? "",
    onChange: (event: ChangeEvent<HTMLInputElement>) =>
      onDraft({ [name]: event.target.value }),
  });
  const [message, setMessage] = useStatusLine();
  const hadRecord = useRef(false);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const roundNameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (record) hadRecord.current = true;
  }, [record]);
  /** What's typed stays, and the next press saves it as a new record. */
  function sayDeletedElsewhere() {
    hadRecord.current = false;
    setMessage(
      `Another tab deleted your research for ${company.name}, so nothing was saved. What you typed is still here, and pressing the button again saves it as a new record.`,
    );
  }
  return (
    <>
      <form
        className="pw-list"
        onSubmit={(event) => {
          event.preventDefault();
          let saved = false;
          let gone = false;
          update((latest) => {
            const current = latest.find((item) => item.id === company.id);
            gone = hadRecord.current && !current;
            if (gone || (!current && latest.length >= 20)) return latest;
            const next = {
              id: company.id,
              notes,
              rounds: current?.rounds ?? [],
            };
            saved = true;
            return current
              ? latest.map((item) => (item.id === company.id ? next : item))
              : [...latest, next];
          });
          if (gone) {
            sayDeletedElsewhere();
            return;
          }
          if (saved) onDraft({ notes: undefined });
          setMessage(
            saved
              ? "Notes saved."
              : "The limit is 20 companies. Delete the research for one to make room.",
          );
        }}
      >
        <label className="pw-field">
          Research notes
          <textarea
            ref={notesRef}
            maxLength={4000}
            value={notes}
            onChange={(event) => onDraft({ notes: event.target.value })}
          />
        </label>
        <div className="pw-actions">
          <button type="submit" onClick={ignoreSecondPress}>Save notes</button>
          <ConfirmRemove
            label="Delete personal research"
            name={`for ${company.name}`}
            emptyFocusRef={notesRef}
            onConfirm={() => {
              update((latest) =>
                latest.filter((item) => item.id !== company.id),
              );
              onDraft({ notes: undefined });
              hadRecord.current = false;
              setMessage("Personal notes and rounds deleted.");
            }}
          />
        </div>
      </form>
      <h3>Funding timeline for {company.name}</h3>
      <ul className="pw-list">
        {[
          {
            id: "catalog",
            date: company.lastRound.date,
            stage: company.lastRound.stage,
            amount: company.lastRound.amount,
            sourceUrl: company.lastRound.sourceUrl,
            personal: false,
          },
          ...(record?.rounds ?? []).map((round) => ({
            ...round,
            personal: true,
          })),
        ]
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((round) => (
            <li key={round.id}>
              <p>
                {round.date} · {round.stage} · {money(round.amount)} ·{" "}
                {round.personal ? "Your research" : "Catalog round"}
              </p>
              <div className="pw-actions">
                {isSourceUrl(round.sourceUrl) ? (
                  <a
                    className="pw-source"
                    href={round.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Read announcement
                  </a>
                ) : (
                  <span className="pw-note">No source link in the catalog</span>
                )}
                {round.personal ? (
                  <ConfirmRemove
                    label="Delete round"
                    name={`${round.stage} on ${round.date}`}
                    emptyFocusRef={roundNameRef}
                    onConfirm={() => {
                      update((latest) =>
                        latest.map((item) =>
                          item.id === company.id
                            ? {
                                ...item,
                                rounds: item.rounds.filter(
                                  (r) => r.id !== round.id,
                                ),
                              }
                            : item,
                        ),
                      );
                      setMessage(`Deleted ${round.stage} dated ${round.date}.`);
                    }}
                  />
                ) : null}
              </div>
            </li>
          ))}
      </ul>
      <form
        className="pw-fields"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const amountText = String(data.get("amount") ?? "").trim();
          const round = parseCompanyResearch(
            JSON.stringify([
              {
                id: company.id,
                notes: "",
                rounds: [
                  {
                    id: prefixedId("round"),
                    stage: data.get("stage"),
                    date: data.get("date"),
                    amount: amountText ? Number(amountText) : null,
                    sourceUrl: String(data.get("source") ?? "").trim(),
                  },
                ],
              },
            ]),
          )[0]?.rounds[0];
          if (!round) {
            setMessage(
              "Enter a round name, a real date, a valid amount or blank, and an https source link.",
            );
            return;
          }
          let saved = false;
          let gone = false;
          update((latest) => {
            gone = hadRecord.current && !latest.some((item) => item.id === company.id);
            const next = gone ? latest : appendResearchRound(latest, company.id, round);
            saved = next !== latest;
            return next;
          });
          if (gone) {
            sayDeletedElsewhere();
            return;
          }
          setMessage(
            saved
              ? "Funding round saved."
              : "The limit is 30 rounds per company and 20 research records.",
          );
          if (saved) {
            // Also clears the submit's user-invalid state, so the emptied date does not paint as an error.
            event.currentTarget.reset();
            onDraft({
              stage: undefined,
              date: undefined,
              amount: undefined,
              source: undefined,
            });
          }
        }}
      >
        <label className="pw-field">
          Round name
          <input ref={roundNameRef} {...roundField("stage")} maxLength={80} required placeholder="Series B" />
        </label>
        <label className="pw-field">
          Announcement date
          {/* Firefox empties a whole date when a value is set while one part is missing, so this field keeps
              its own, and only a whole date, or one cleared whole, goes to the draft. */}
          <input
            {...roundField("date")}
            value={undefined}
            defaultValue={draft.date ?? ""}
            onChange={(event) => {
              if (event.target.value) onDraft({ date: event.target.value });
            }}
            onBlur={(event) => {
              if (!event.target.validity.badInput) onDraft({ date: event.target.value });
            }}
            type="date"
            required
          />
        </label>
        <label className="pw-field">
          Round amount in USD (blank if undisclosed)
          <input {...roundField("amount")} type="number" min={0} max={1e12} step="0.01" />
        </label>
        <label className="pw-field">
          Announcement source link
          <input
            {...roundField("source")}
            type="url"
            maxLength={1500}
            required
            placeholder="https://"
          />
        </label>
        <button type="submit" onClick={ignoreSecondPress}>Add funding round</button>
      </form>
      <p role="status" className="pw-note">
        {message}
      </p>
    </>
  );
}
