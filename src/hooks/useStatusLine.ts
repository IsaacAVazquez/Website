import { useState } from "react";

/**
 * The text of a status line, and its setter. A screen reader reads the line out when its text
 * changes, so the same sentence twice in a row gets a space at the end that nobody sees.
 */
export function useStatusLine() {
  const [text, setText] = useState("");
  const say = (next: string) => setText((last) => (next && last === next ? `${next}\xa0` : next));
  return [text, say] as const;
}
