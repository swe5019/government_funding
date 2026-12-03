import { plans } from "@/config/plans";
import { Prisma } from "@/generated/prisma/client";
import { dataConfig } from "@/config/data";
import { prisma } from "@/lib/db";
import { dataWindow } from "@/lib/gating/dataCutoff";
import { CONFIRMED_SQL } from "@/lib/mapping/sql";
import { parseScreenerFilters } from "@/lib/screener/filters";
import { runScreener, type ScreenerRow } from "@/lib/screener/query";

/**
 * Public (free-tier view) rankings and per-company headline numbers for search pages and
 * metadata. Always the free plan's window so public pages and search snippets agree.
 */
const publicWindow = () => dataWindow(plans.free.entitlements);

/** Public companies by federal awards over the last 12 months, largest first. */
export async function getTopContractors(limit: number): Promise<ScreenerRow[]> {
  const rows = await runScreener(parseScreenerFilters({}), publicWindow(), new Date(), limit);
  return rows.filter((r) => r.last12 > 0);
}

export interface CompanySnippet {
  name: string;
  last12: number;
  topAgency: string | null;
}

/** Name, last-12-month total and top agency for a ticker's title and description, or null. */
export async function getCompanySnippet(ticker: string): Promise<CompanySnippet | null> {
  const t = ticker.trim().toUpperCase();
  const company = await prisma.company.findFirst({
    where: { OR: [{ ticker: t }, { tickers: { has: t } }], NOT: { ticker: { startsWith: "X:" } } },
    select: { cik: true, name: true },
  });
  if (!company) return null;
  const win = publicWindow();
  const now = new Date();
  const since12 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const [totals, agency] = await Promise.all([
    prisma.companyAwardMonthly.aggregate({
      where: { companyCik: company.cik, view: win.view, agencyCode: "ALL", category: "ALL", includesPossible: false, month: { gte: since12 } },
      _sum: { obligated: true },
    }),
    prisma.$queryRaw<{ name: string | null }[]>`
      SELECT ag.name FROM "CompanyAwardMonthly" x LEFT JOIN "Agency" ag ON ag.code = x."agencyCode"
      WHERE x."companyCik" = ${company.cik} AND x.view = ${win.view}::"DataView" AND x."agencyCode" <> 'ALL'
        AND x.category = 'ALL' AND NOT x."includesPossible" AND x.month >= ${since12}::date
      GROUP BY ag.name ORDER BY SUM(x.obligated) DESC LIMIT 1`,
  ]);
  return { name: company.name, last12: Number(totals._sum.obligated ?? 0), topAgency: agency[0]?.name ?? null };
}

/** Tickers with a confirmed recipient link and some award activity: the company pages worth indexing. */
export async function getIndexableTickers(limit: number): Promise<string[]> {
  const rows = await prisma.$queryRawUnsafe<{ ticker: string }[]>(
    `SELECT DISTINCT c.ticker FROM "TickerMatch" tm JOIN "Company" c ON c.cik = tm."companyCik"
     WHERE ${CONFIRMED_SQL} AND c.ticker NOT LIKE 'X:%'
       AND EXISTS (SELECT 1 FROM "CompanyAwardMonthly" m WHERE m."companyCik" = c.cik AND m."agencyCode" = 'ALL'
                   AND m.category = 'ALL' AND m.obligated <> 0)
     ORDER BY 1 LIMIT $1`,
    limit,
  );
  return rows.map((r) => r.ticker);
}

/** Calendar years with a ranking page: from the first full year of loaded history to this year. */
export function rankingYears(now = new Date()): number[] {
  const out: number[] = [];
  for (let y = dataConfig.rankingsFirstYear; y <= now.getUTCFullYear(); y++) out.push(y);
  return out;
}

export interface YearRankingRow {
  cik: string;
  ticker: string;
  name: string;
  sector: string | null;
  total: number;
  topAgency: string | null;
}

/** Public companies by net federal obligations in one calendar year (free view), largest first. */
export async function getTopContractorsForYear(year: number, limit: number): Promise<YearRankingRow[]> {
  const view = publicWindow().view;
  const from = `${year}-01-01`;
  const to = `${year}-12-01`;
  const rows = await prisma.$queryRaw<(Omit<YearRankingRow, "total"> & { total: string })[]>(Prisma.sql`
    WITH a AS (
      SELECT "companyCik" AS cik, SUM(obligated) AS total
      FROM "CompanyAwardMonthly"
      WHERE view = ${view}::"DataView" AND "agencyCode" = 'ALL' AND category = 'ALL' AND NOT "includesPossible"
        AND month BETWEEN ${from}::date AND ${to}::date
      GROUP BY 1
      HAVING SUM(obligated) > 0
    )
    SELECT c.cik, c.ticker, c.name, c.sector, a.total::text AS total,
           (SELECT ag.name FROM "CompanyAwardMonthly" x LEFT JOIN "Agency" ag ON ag.code = x."agencyCode"
            WHERE x."companyCik" = c.cik AND x.view = ${view}::"DataView" AND x."agencyCode" <> 'ALL'
              AND x.category = 'ALL' AND NOT x."includesPossible" AND x.month BETWEEN ${from}::date AND ${to}::date
            GROUP BY ag.name ORDER BY SUM(x.obligated) DESC LIMIT 1) AS "topAgency"
    FROM a JOIN "Company" c ON c.cik = a.cik
    WHERE c.ticker NOT LIKE 'X:%'
    ORDER BY a.total DESC, c.ticker ASC
    LIMIT ${limit}`);
  return rows.map((r) => ({ ...r, total: Number(r.total) }));
}

