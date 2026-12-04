import { lockups } from "@/config/lockups";
import { CONFIRMED_SQL } from "@/lib/mapping/sql";
import { fetchSharesOutstanding, type SharePoint } from "@/lib/sources/edgar/xbrl";
import { consoleLogger, jobPool, runChunk, type Logger } from "./runner";

const HISTORY_YEARS = 5;

/**
 * Shares outstanding history from SEC XBRL for companies with confirmed award links and every
 * company in the lock-up list. Each company's failure is logged and skipped.
 */
export async function shareCounts(
  opts: { log?: Logger; limit?: number; fetch?: (cik: string) => Promise<SharePoint[]> } = {},
) {
  const log = opts.log ?? consoleLogger;
  const fetchPoints = opts.fetch ?? fetchSharesOutstanding;
  const lockupTickers = lockups.map((l) => l.ticker);
  const { rows: companies } = await jobPool().query<{ cik: string }>(
    `SELECT DISTINCT cik FROM (
       SELECT tm."companyCik" AS cik FROM "TickerMatch" tm WHERE ${CONFIRMED_SQL}
       UNION SELECT cik FROM "Company" WHERE ticker = ANY($2::text[]) OR tickers && $2::text[]
     ) x ORDER BY 1 LIMIT $1`,
    [opts.limit ?? 100_000, lockupTickers],
  );
  const since = `${new Date().getUTCFullYear() - HISTORY_YEARS}-01-01`;

  await runChunk(
    { job: "share_counts", chunkKey: new Date().toISOString(), params: { companies: companies.length }, force: true, attempts: 1, log },
    async ({ client, stats }) => {
      for (const { cik } of companies) {
        stats.rowsRead++;
        try {
          const points = (await fetchPoints(cik)).filter((p) => p.asOf >= since);
          for (const p of points) {
            await client.query(
              `INSERT INTO "ShareCount" ("companyCik", "asOf", shares, form, accession, "filedAt", concept)
               VALUES ($1, $2::date, $3, $4, $5, $6::date, $7)
               ON CONFLICT ("companyCik", "asOf") DO UPDATE SET shares = EXCLUDED.shares, form = EXCLUDED.form,
                 accession = EXCLUDED.accession, "filedAt" = EXCLUDED."filedAt", concept = EXCLUDED.concept
               WHERE "ShareCount"."filedAt" <= EXCLUDED."filedAt"`,
              [cik, p.asOf, p.shares, p.form, p.accession, p.filedAt, p.concept],
            );
          }
          stats.rowsUpserted += points.length;
        } catch (err) {
          stats.rowsSkipped++;
          log.error(`share counts for ${cik} failed: ${err instanceof Error ? err.message : err}`);
        }
      }
    },
  );
}
