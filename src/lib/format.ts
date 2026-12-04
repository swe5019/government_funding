type Num = number | string | { toString(): string } | null | undefined;

const toNum = (v: Num) => (v === null || v === undefined ? 0 : Number(v.toString()));

/** $1.25B, $48.5M, $700M, $750K, $1,200 (no trailing zeros) */
export function formatUsdCompact(v: Num): string {
  const n = toNum(v);
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const trim = (x: string) => (x.includes(".") ? x.replace(/\.?0+$/, "") : x);
  if (abs >= 1e9) return `${sign}$${trim((abs / 1e9).toFixed(abs >= 1e10 ? 1 : 2))}B`;
  if (abs >= 1e6) return `${sign}$${trim((abs / 1e6).toFixed(abs >= 1e7 ? 1 : 2))}M`;
  if (abs >= 1e4) return `${sign}$${Math.round(abs / 1e3)}K`;
  return `${sign}$${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export function formatUsd(v: Num): string {
  return toNum(v).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

export function formatDateTime(d: Date | string): string {
  return new Date(d).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

export function formatMonth(d: Date | string): string {
  return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "short", timeZone: "UTC" });
}

const RECIPIENT_TYPE_LABELS: Record<string, string> = {
  BUSINESS: "Business",
  NONPROFIT: "Nonprofit",
  GOVERNMENT: "Government",
  HIGHER_ED: "Higher education",
  INDIVIDUAL: "Individuals / aggregated",
  OTHER: "Other",
  UNKNOWN: "Unknown",
};

export const recipientTypeLabel = (t: string) => RECIPIENT_TYPE_LABELS[t] ?? t;

const LOWER_WORDS = new Set(["of", "the", "and", "for"]);

/**
 * "LOCKHEED MARTIN CORP" -> "Lockheed Martin": SEC names are often upper case with legal suffixes.
 * Short or symbol-bearing words (RTX, AT&T, L3HARRIS) stay upper case since they're usually acronyms.
 */
export function displayCompanyName(name: string): string {
  // SEC adds the state of incorporation, e.g. "/DE/".
  const base = name.replace(/\s*\/[A-Z]{2,3}\/?\s*$/, "");
  const trimmed = base.replace(/[,.]?\s+(inc|corp|corporation|co|company|ltd|plc|llc|holdings?|group|n\.?v|s\.?a)\.?$/i, "").trim() || base;
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  return trimmed
    .split(/\s+/)
    .map((w, i) => {
      const lower = w.toLowerCase();
      if (i > 0 && LOWER_WORDS.has(lower)) return lower;
      if (w.length <= 3 || /[^A-Z'-]/.test(w)) return w;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

/** 6.4B, 797.6M, 42.9M, 6,292 (share counts, not dollars). */
export function formatShares(n: number): string {
  const abs = Math.abs(n);
  const trim = (x: string) => (x.includes(".") ? x.replace(/\.?0+$/, "") : x);
  if (abs >= 1e9) return `${trim((n / 1e9).toFixed(2))}B`;
  if (abs >= 1e6) return `${trim((n / 1e6).toFixed(1))}M`;
  return Math.round(n).toLocaleString("en-US");
}
