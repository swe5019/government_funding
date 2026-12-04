import { COMMITMENT_TICKERS, FUNDED_COMPANY_SQL } from "@/lib/dilution";
import { fetchSharesOutstanding, type SharePoint } from "@/lib/sources/edgar/xbrl";
import { consoleLogger, jobPool, runChunk, type Logger } from "./runner";

const HISTORY_YEARS = 5;

/**
 * Shares outstanding history from SEC XBRL for companies that get federal money (award data or
 * an announced federal deal). Each company's failure is logged and skipped.
 */
export async function shareCounts(
  opts: { log?: Logger; limit?: number; fetch?: (cik: string) => Promise<SharePoint[]> } = {},
) {
  const log = opts.log ?? consoleLogger;
  const fetchPoints = opts.fetch ?? fetchSharesOutstanding;
  // Only companies that get federal money: the dilution tracker isn't shown for others.
  const { rows: companies } = await jobPool().query<{ cik: string }>(
    `SELECT c.cik FROM "Company" c WHERE ${FUNDED_COMPANY_SQL("$2")} ORDER BY 1 LIMIT $1`,
    [opts.limit ?? 100_000, COMMITMENT_TICKERS],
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
