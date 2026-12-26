import { normalizeHexColor } from "@/lib/hexColor";

/**
 * BART's own colour for each line, by the name its feeds give the line. The
 * route feed has sent a line another line's colour (the site audit of December
 * 23, 2026 found that in 31 of the 187 copies saved since October 2), so the
 * name decides, and the feed's hex is read only for a line that isn't listed.
 */
export const BART_LINE_COLORS: ReadonlyMap<string, string> = new Map([
  ["blue", "#0099cc"],
  ["green", "#339933"],
  ["grey", "#b0bec7"],
  ["orange", "#ff9933"],
  ["red", "#ff0000"],
  ["yellow", "#ffff33"],
]);

export function transitLineColor(lineName: string, feedHex: unknown): string {
  return (
    BART_LINE_COLORS.get(lineName.trim().toLowerCase()) ?? normalizeHexColor(feedHex) ?? "#888888"
  );
}
