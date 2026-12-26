import type { ReactNode } from "react";

/** Says that the browser refused a save, so what is on the page lasts only while it stays open. */
export function StorageNotice({
  status,
  className = "pw-note",
  children = "Browser storage is unavailable. Changes will last only while this page stays open.",
}: {
  status: string;
  className?: string;
  /** The page's own words, where they say more. */
  children?: ReactNode;
}) {
  // The region is in the page before its words are, so a failed save is read out.
  return (
    <div role="status" className="c97-status">
      {status === "memory-only" ? <p className={className}>{children}</p> : null}
    </div>
  );
}
