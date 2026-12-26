"use client";

import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { X } from "lucide-react";
import { useModal } from "@/hooks/useModal";
import { isSecondPress } from "@/lib/doublePress";
import {
  cleanRelativePath,
  cleanUrl,
  MAX_NOTES_LENGTH,
  MAX_TEXT_LENGTH,
  MBA_APPLICATION_PRIORITIES,
  MBA_APPLICATION_PRIORITY_LABELS,
  MBA_APPLICATION_STATUSES,
  MBA_APPLICATION_STATUS_LABELS,
} from "@/lib/mba-applications";
import type {
  MBAApplicationPriority,
  MBAApplicationStatus,
  MBATrackedApplication,
} from "@/types/mba-jobs";
import {
  getApplicationFormState,
  type ApplicationFormState,
} from "./application-form";

/**
 * Add/edit modal for a tracked MBA application. Code-split via `next/dynamic`
 * and mounted only while open, so its form markup loads on first use.
 */
function FormField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid" style={{ gap: "var(--c97-sp-1)" }}>
      <span className="mba-refine-label" style={{ paddingTop: 0 }}>{label}</span>
      {children}
    </label>
  );
}

/** The fields a save has to be able to read, and what to say beside the label when it can't. */
const CHECKED_FIELDS = {
  applyUrl: { read: cleanUrl, problem: "isn’t a web address" },
  sourceUrl: { read: cleanUrl, problem: "isn’t a web address" },
  materialsDir: { read: cleanRelativePath, problem: "must look like private/job-search/roles/acme" },
};

export default function ApplicationEditDialog({
  isOpen,
  application,
  onClose,
  onSave,
}: {
  isOpen: boolean;
  application: MBATrackedApplication | null;
  onClose: () => void;
  /** False when the application is gone, so the edit had nowhere to go. */
  onSave: (form: ApplicationFormState, application: MBATrackedApplication | null) => boolean;
}) {
  const [form, setForm] = useState<ApplicationFormState>(() =>
    getApplicationFormState(application)
  );
  // A half-typed address isn't called wrong until its field is left or Save is pressed.
  const [typing, setTyping] = useState<keyof typeof CHECKED_FIELDS | null>(null);
  // Another tab deleted the application, so what's typed here is a new one.
  const [gone, setGone] = useState(false);
  const goneRef = useRef<HTMLParagraphElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  // Text selected in a field with a drag that ends out here isn't a press on the backdrop.
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Dialog form mirrors the selected application each time it opens.
    setForm(getApplicationFormState(application));
  }, [application, isOpen]);

  useModal(dialogRef, isOpen, onClose, { initialFocusRef: closeRef, lockScroll: false });

  if (!isOpen) return null;

  const canSave = form.companyName.trim() && form.title.trim();

  function save(event: MouseEvent<HTMLButtonElement>) {
    // The second half of a double click would add what the first has just said is gone.
    if (isSecondPress(event)) return;
    flushSync(() => setTyping(null));
    const unread = dialogRef.current?.querySelector<HTMLElement>("[aria-invalid]");
    if (unread) {
      unread.focus();
      // Focus alone can leave the words above the field out of sight.
      unread.parentElement?.scrollIntoView?.({ block: "nearest" });
      return;
    }
    if (onSave(form, gone ? null : application)) return;
    flushSync(() => setGone(true));
    goneRef.current?.focus();
  }

  // The problem prints on the label's own row, so it moves nothing below it unless larger text wraps it.
  function checkedField(
    key: keyof typeof CHECKED_FIELDS,
    label: string,
    input: InputHTMLAttributes<HTMLInputElement>
  ) {
    const { read, problem } = CHECKED_FIELDS[key];
    const id = `application-dialog-${key}`;
    const isBad = key !== typing && form[key].trim() !== "" && !read(form[key]);
    return (
      <div className="relative grid" style={{ gap: "var(--c97-sp-1)", scrollMarginTop: "var(--c97-sp-2)" }}>
        <div className="flex flex-wrap items-center" style={{ columnGap: "0.25em" }}>
          <label htmlFor={id} className="mba-refine-label" style={{ paddingTop: 0 }}>{label}</label>
          <span id={`${id}-problem`} role="status" className="mba-error">
            {isBad && <><span className="sr-only">{label} </span>{problem}</>}
          </span>
        </div>
        <input
          {...input}
          id={id}
          value={form[key]}
          onChange={(event) => {
            setTyping(key);
            setForm((current) => ({ ...current, [key]: event.target.value }));
          }}
          onBlur={() => setTyping(null)}
          aria-invalid={isBad || undefined}
          aria-describedby={isBad ? `${id}-problem` : undefined}
          className="c97-field"
        />
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[var(--c97-z-modal)] flex items-center justify-center overflow-y-auto"
      style={{ padding: "var(--c97-sp-2)", background: "var(--c97-scrim)" }}
      role="presentation"
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && pressedBackdrop.current) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="application-dialog-title"
        className="mba-dialog w-full max-w-2xl overflow-y-auto"
        style={{ maxHeight: "90dvh" }}
      >
        <div className="flex items-start justify-between" style={{ gap: "var(--c97-sp-2)" }}>
          <div>
            <h2 id="application-dialog-title" className="mba-h2">
              {application && !gone ? "Edit application" : "Add application"}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center"
            aria-label="Close application dialog"
            style={{ color: "var(--c97-ink-2)" }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2" style={{ marginTop: "var(--c97-sp-3)", gap: "var(--c97-sp-2)" }}>
          <FormField label="Company">
            <input
              value={form.companyName}
              onChange={(event) =>
                setForm((current) => ({ ...current, companyName: event.target.value }))
              }
              required
              maxLength={MAX_TEXT_LENGTH}
              className="c97-field"
            />
          </FormField>
          <FormField label="Role">
            <input
              value={form.title}
              onChange={(event) =>
                setForm((current) => ({ ...current, title: event.target.value }))
              }
              required
              maxLength={MAX_TEXT_LENGTH}
              className="c97-field"
            />
          </FormField>
          <FormField label="Location">
            <input
              value={form.location}
              onChange={(event) =>
                setForm((current) => ({ ...current, location: event.target.value }))
              }
              maxLength={MAX_TEXT_LENGTH}
              className="c97-field"
            />
          </FormField>
          <FormField label="Department">
            <input
              value={form.department}
              onChange={(event) =>
                setForm((current) => ({ ...current, department: event.target.value }))
              }
              maxLength={MAX_TEXT_LENGTH}
              className="c97-field"
            />
          </FormField>
          {checkedField("applyUrl", "Application URL", { inputMode: "url" })}
          {checkedField("sourceUrl", "Source URL", { inputMode: "url" })}
          <FormField label="Status">
            <select
              value={form.status}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  status: event.target.value as MBAApplicationStatus,
                }))
              }
              className="c97-field"
            >
              {MBA_APPLICATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {MBA_APPLICATION_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Priority">
            <select
              value={form.priority}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  priority: event.target.value as MBAApplicationPriority,
                }))
              }
              className="c97-field"
            >
              {MBA_APPLICATION_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {MBA_APPLICATION_PRIORITY_LABELS[priority]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Follow-up date">
            <input
              type="date"
              value={form.followUpDate}
              onChange={(event) =>
                setForm((current) => ({ ...current, followUpDate: event.target.value }))
              }
              className="c97-field"
            />
          </FormField>
          <FormField label="Deadline">
            <input
              type="date"
              value={form.deadline}
              onChange={(event) =>
                setForm((current) => ({ ...current, deadline: event.target.value }))
              }
              className="c97-field"
            />
          </FormField>
          <FormField label="Contact">
            <input
              value={form.contact}
              onChange={(event) =>
                setForm((current) => ({ ...current, contact: event.target.value }))
              }
              maxLength={MAX_TEXT_LENGTH}
              className="c97-field"
            />
          </FormField>
          <FormField label="Applied via">
            <input
              value={form.appliedVia}
              onChange={(event) =>
                setForm((current) => ({ ...current, appliedVia: event.target.value }))
              }
              maxLength={MAX_TEXT_LENGTH}
              className="c97-field"
              placeholder="Referral, portal, recruiter…"
            />
          </FormField>
          <FormField label="Fit score (0 to 100)">
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={form.fitScore}
              onChange={(event) =>
                setForm((current) => ({ ...current, fitScore: event.target.value }))
              }
              className="c97-field"
              inputMode="numeric"
            />
          </FormField>
          {checkedField("materialsDir", "Materials folder", { placeholder: "private/job-search/roles/…" })}
          <div className="sm:col-span-2">
            <FormField label="Fit rationale">
              <textarea
                value={form.fitRationale}
                onChange={(event) =>
                  setForm((current) => ({ ...current, fitRationale: event.target.value }))
                }
                maxLength={MAX_NOTES_LENGTH}
                rows={4}
                className="c97-field resize-y"
              />
            </FormField>
            {/* The page keeps a rationale only beside a score, so say so before Save drops the text. */}
            <p className="mba-small mba-live" role="status" style={{ marginTop: "var(--c97-sp-1)" }}>
              {form.fitRationale.trim() && !form.fitScore.trim()
                ? "Add a fit score to keep this rationale"
                : ""}
            </p>
          </div>
          <div className="sm:col-span-2">
            <FormField label="Notes">
              <textarea
                value={form.notes}
                onChange={(event) =>
                  setForm((current) => ({ ...current, notes: event.target.value }))
                }
                maxLength={MAX_NOTES_LENGTH}
                className="c97-field min-h-28 resize-y"
              />
            </FormField>
          </div>
        </div>

        {gone && (
          <p
            ref={goneRef}
            role="alert"
            tabIndex={-1}
            className="mba-error"
            style={{ marginTop: "var(--c97-sp-2)" }}
          >
            This application is no longer in the pipeline, so the edit wasn&rsquo;t saved. What you
            typed is still here to add as a new one.
          </p>
        )}
        <div className="flex flex-wrap justify-end" style={{ marginTop: "var(--c97-sp-3)", gap: "var(--c97-sp-2)" }}>
          <button type="button" onClick={onClose} className="c97-btn-ghost">
            Cancel
          </button>
          {!canSave && (
            <p id="application-dialog-hint" className="mba-small" style={{ alignSelf: "center" }}>
              Add a company and a role to save
            </p>
          )}
          <button
            type="button"
            // The press leaves focus in the field, so a problem that wraps can't move Save out from under it.
            onMouseDown={(event) => event.preventDefault()}
            onClick={save}
            disabled={!canSave}
            aria-describedby={canSave ? undefined : "application-dialog-hint"}
            className="c97-btn"
          >
            Save application
          </button>
        </div>
      </div>
    </div>
  );
}
