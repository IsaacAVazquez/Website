/**
 * An outside colour as CSS can use it, meaning "#" and six hex digits, or null.
 * Feeds send the hex with or without its "#". These values are printed into
 * style attributes, where any other text could add declarations of its own.
 */
export function normalizeHexColor(color: unknown): string | null {
  const hex = typeof color === "string" ? color.trim().replace(/^#/, "") : "";
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex}` : null;
}
