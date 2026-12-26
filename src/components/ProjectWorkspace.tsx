"use client";

import { useRef, useState, type ReactNode } from "react";
import { focusNeighbour } from "@/components/ui/ConfirmRemove";
import "./project-workspace.css";

export function ProjectWorkspace({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="pw-root" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <p className="pw-note">{description}</p>
      {children}
    </section>
  );
}

export function FollowPicker({
  options,
  ids,
  onToggle,
  label,
}: {
  options: { id: string; name: string }[];
  ids: string[];
  onToggle: (id: string) => void;
  label: string;
}) {
  const selectRef = useRef<HTMLSelectElement>(null);
  const [message, setMessage] = useState("");
  const nameOf = (id: string) => options.find((item) => item.id === id)?.name;
  const isFull = ids.length >= 20;
  return (
    <div className="pw-follow">
      <label className="pw-field">
        {label}
        <select
          ref={selectRef}
          aria-label={label}
          value=""
          onChange={(event) => {
            const id = event.target.value;
            if (!id) return;
            onToggle(id);
            setMessage(`Following ${nameOf(id) ?? id}.`);
          }}
        >
          {/* A full list offers nothing more, and the picker stays on, so it keeps its focus. */}
          <option value="">{isFull ? "Limit of 20 reached" : "Choose to follow"}</option>
          {options
            .filter((item) => !isFull && !ids.includes(item.id))
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
        </select>
      </label>
      {isFull ? (
        <p className="pw-note">The limit is 20. Remove an item to make room.</p>
      ) : null}
      {ids.length ? (
        <ul className="pw-followed">
          {ids.map((id) => (
            <li key={id}>
              <span>
                {nameOf(id) ?? `${id} (unavailable in this snapshot)`}
              </span>
              <button
                type="button"
                onClick={(event) => {
                  focusNeighbour(event.currentTarget.closest("li"), selectRef.current);
                  onToggle(id);
                  setMessage(`Unfollowed ${nameOf(id) ?? id}.`);
                }}
                aria-label={`Unfollow ${nameOf(id) ?? id}`}
              >
                Unfollow
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pw-note">
          Nothing followed yet. Choose an item above to keep it here.
        </p>
      )}
      <p role="status" className="sr-only">
        {message}
      </p>
    </div>
  );
}
