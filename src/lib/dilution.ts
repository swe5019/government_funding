import { commitments } from "@/config/commitments";
import { lockups, type Lockup } from "@/config/lockups";
import { prisma } from "@/lib/db";

/** SEC forms that register or sell shares, with plain-English labels. */
export const DILUTION_FORM_LABELS = {
  "S-1": "Registration statement (IPO or resale)",
  "F-1": "Registration statement (foreign issuer IPO or resale)",
  "S-3": "Shelf registration (lets the company sell shares later)",
  "S-3ASR": "Automatic shelf registration (lets the company sell shares later)",
  "F-3": "Shelf registration (foreign issuer)",
  "S-4": "Shares registered for a merger or acquisition",
  "S-8": "Shares registered for employee stock plans",
  "424B1": "Final prospectus (priced offering)",
  "424B3": "Prospectus (often resale or merger shares)",
  "424B4": "Final prospectus (priced offering)",
  "424B5": "Prospectus supplement (offering from a shelf)",
  "424B7": "Prospectus supplement (resale by existing holders)",
} as const;
export const DILUTION_FORMS = Object.keys(DILUTION_FORM_LABELS) as (keyof typeof DILUTION_FORM_LABELS)[];
export const dilutionFormLabel = (form: string) => DILUTION_FORM_LABELS[form as keyof typeof DILUTION_FORM_LABELS] ?? form;

export interface SharePointRow {
  asOf: Date;
  shares: number;
  form: string;
  accession: string;
  filedAt: Date;
}

export async function getShareHistory(cik: string): Promise<SharePointRow[]> {
  const rows = await prisma.shareCount.findMany({ where: { companyCik: cik }, orderBy: { asOf: "asc" } });
  return rows.map((r) => ({ asOf: r.asOf, shares: Number(r.shares), form: r.form, accession: r.accession, filedAt: r.filedAt }));
}

/** Change from the latest point vs the last point at least `years` earlier (fraction, 0.5 = +50%). */
export function shareChange(history: SharePointRow[], years: number): { from: SharePointRow; to: SharePointRow; change: number } | null {
  const to = history.at(-1);
  if (!to) return null;
  const cutoff = new Date(to.asOf);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - years);
  const from = [...history].reverse().find((p) => p.asOf <= cutoff);
  if (!from || from.shares <= 0) return null;
  return { from, to, change: to.shares / from.shares - 1 };
}

export async function getDilutionFilings(cik: string, days = 730) {
  return prisma.secFiling.findMany({
    where: { companyCik: cik, form: { in: [...DILUTION_FORMS] }, filedAt: { gte: new Date(Date.now() - days * 86_400_000) } },
    orderBy: { filedAt: "desc" },
    take: 25,
  });
}

export function getLockup(tickers: string[]): Lockup | null {
  const set = new Set(tickers.map((t) => t.toUpperCase()));
  return lockups.find((l) => set.has(l.ticker)) ?? null;
}

export type ReleaseStatus = "released" | "next" | "upcoming" | "pending" | "not_triggered";

export interface ScheduledRelease {
  index: number;
  /** Date shown and used for ordering: fixed, actual (event happened) or null if not yet known. */
  date: string | null;
  dateKind: "fixed" | "actual" | "no_later_than" | "unknown";
  status: ReleaseStatus;
  release: Lockup["releases"][number];
}

/** Releases with a status relative to `today` (YYYY-MM-DD); the first future dated one is "next". */
export function scheduleFor(lockup: Lockup, today: string): ScheduledRelease[] {
  const out: ScheduledRelease[] = lockup.releases.map((release, index) => {
    const date = release.date ?? release.actualDate ?? release.noLaterThan ?? null;
    const dateKind = release.date ? "fixed" : release.actualDate ? "actual" : release.noLaterThan ? "no_later_than" : "unknown";
    let status: ReleaseStatus = "upcoming";
    if (release.conditionMet === false) status = "not_triggered";
    else if (date && date <= today) status = "released";
    else if (dateKind === "no_later_than" || !date) status = "pending";
    return { index, date, dateKind, status, release };
  });
  const next = out
    .filter((r) => r.status === "upcoming" && r.date)
    .sort((a, b) => a.date!.localeCompare(b.date!))[0];
  if (next) next.status = "next";
  return out;
}

/** Tickers named in announced federal deals (src/config/commitments.ts). */
export const COMMITMENT_TICKERS: string[] = [
  ...new Set(commitments.filter((c) => c.stage !== "awarded").flatMap((c) => c.recipients.map((r) => r.ticker).filter((t): t is string => !!t))),
];

/**
 * SQL for "this company gets federal money": award obligations linked to it, or it's named in
 * an announced federal deal. `$n` must be the commitment tickers (text[]); `c` aliases "Company".
 * The dilution tracker only covers these companies.
 */
export const FUNDED_COMPANY_SQL = (tickersParam: string) => `(
  EXISTS (SELECT 1 FROM "CompanyAwardMonthly" m WHERE m."companyCik" = c.cik AND m."agencyCode" = 'ALL'
          AND m.category = 'ALL' AND m.obligated <> 0)
  OR c.ticker = ANY(${tickersParam}::text[]) OR c.tickers && ${tickersParam}::text[])`;

export async function hasGovernmentFunding(cik: string): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<{ ok: boolean }[]>(
    `SELECT ${FUNDED_COMPANY_SQL("$2")} AS ok FROM "Company" c WHERE c.cik = $1`,
    cik,
    COMMITMENT_TICKERS,
  );
  return rows[0]?.ok ?? false;
}

/** Lock-up companies that get federal money (by ticker). */
export async function fundedLockupTickers(): Promise<Set<string>> {
  const rows = await prisma.$queryRawUnsafe<{ ticker: string; tickers: string[] }[]>(
    `SELECT c.ticker, c.tickers FROM "Company" c
     WHERE (c.ticker = ANY($1::text[]) OR c.tickers && $1::text[]) AND ${FUNDED_COMPANY_SQL("$2")}`,
    lockups.map((l) => l.ticker),
    COMMITMENT_TICKERS,
  );
  return new Set(rows.flatMap((r) => [r.ticker, ...r.tickers]));
}

/** Upcoming dated releases across the given companies, soonest first (for the lock-up calendar). */
export function upcomingReleases(today: string, onlyTickers?: Set<string>) {
  return lockups
    .filter((l) => !onlyTickers || onlyTickers.has(l.ticker))
    .flatMap((l) => scheduleFor(l, today).map((r) => ({ lockup: l, ...r })))
    .filter((r) => r.status === "next" || r.status === "upcoming" || r.status === "pending")
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.index - b.index);
}
