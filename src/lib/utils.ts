export const publishedDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

/** A finite number clamped to [min, max] (rounded when `integer`), else the fallback. */
export function boundedNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  integer = false,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const bounded = clamp(value, min, max);
  return integer ? Math.round(bounded) : bounded;
}

/** Number from a provider field that may arrive as a string ("+3"); 0 when unparseable. */
export function toNumber(value: number | string | null | undefined): number {
  if (value == null) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = Number(String(value).replace("+", ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** An Error carrying the HTTP status the API route should answer with. */
export class HttpStatusError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `<prefix>-<uuid>`; crypto.randomUUID is missing outside secure contexts, so fall back to random + time. */
export function prefixedId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
}

/** Lowercase ASCII slug, diacritics stripped, capped at 64 chars with no trailing dash. */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
}

/**
 * Compact age label for a timestamp: "5m ago", "3h ago", "2d ago".
 * Sub-minute ages round up to "1m ago"; unparseable input reads "Unknown".
 * Takes "now" as a parameter (from useClientNow(), or Date.now() from inside
 * an effect) instead of reading the clock itself, so a render-path caller
 * can't disagree with the server on the first paint.
 */
export function relativeAge(iso: string, now: number): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  const diffMs = now - date.getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Rounds half away from zero to `digits` decimals, which is what every local copy did. */
export function roundTo(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** `value` when it is one of `allowed`, else the fallback. */
export function enumValue<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/** Escapes the five HTML-significant characters for text or attribute values. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * `Map.groupBy` in a form every browser Next still targets can run; Safari
 * before 17.4 and Chrome before 117 have no `Map.groupBy`, and Next polyfills
 * nothing for module-capable browsers.
 */
export function groupBy<T, K>(items: Iterable<T>, key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

// The start of the text, or of a cell that a program splitting on semicolons,
// tabs, or line breaks would make inside it, plus any spaces, quotes, and
// control characters there. LibreOffice drops a NUL and runs what follows it.
const CSV_CELL_START = String.raw`((?:^|[;\t\r\n])(?:[^\S\t\r\n]|["'\x00-\x08\x0E-\x1F\x7F])*)`;
const CSV_FORMULA_TRIGGER = "(?=[=+\\-@＝＋－＠])";
const CSV_FORMULA = new RegExp(CSV_CELL_START + CSV_FORMULA_TRIGGER, "g");
const CSV_GUARDED_FORMULA = new RegExp(`${CSV_CELL_START}'${CSV_FORMULA_TRIGGER}`, "g");

/**
 * One field of a CSV or tab-separated export. Text that a spreadsheet would run
 * as a formula gets an apostrophe in front of the =, +, -, or @. Quoting alone
 * does not stop it, because a program that splits on semicolons reads a quote
 * in the middle of its cell as an ordinary character. Numbers pass through, so
 * hand a real number over as a number.
 */
export function escapeCsvValue(value: string | number): string {
  if (typeof value === "number") return String(value);
  const raw = value.replace(CSV_FORMULA, "$1'");
  return /[",;\t\r\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

/** Takes the apostrophes `escapeCsvValue` added back out of a parsed field. */
export function unguardCsvValue(value: string): string {
  return value.replace(CSV_GUARDED_FORMULA, "$1");
}

/** US dollars, with cents only when the value has them. */
export function formatDollars(value: number): string {
  // Whole dollars print without cents; anything else prints both cent digits,
  // so 48.5 reads "$48.50" and not "$48.5".
  const digits = value % 1 === 0 ? 0 : 2;
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
