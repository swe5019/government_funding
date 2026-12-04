import { fetchAward, fetchTransactionSum, type UsaAwardDetail } from "@/lib/sources/usaspending/client";
import { CONFIRMED_SQL } from "@/lib/mapping/sql";
import { consoleLogger, runChunk, type Logger } from "./runner";

/**
 * Data-quality checks, stored as a DataQualityRun (+ DataQualityCheck rows for problems):
 *
 * 1. Awards vs USAspending: the largest awards plus a random sample are re-read from
 *    USAspending's award endpoint and compared on total obligation, recipient UEI, awarding
 *    agency and NAICS. A stale total is corrected in place (status "fixed").
 * 2. Company totals vs transactions: for the largest companies, the rolled-up 12-month total
 *    (CompanyAwardMonthly) is recomputed straight from AwardTransaction; any difference means a
 *    rollup bug.
 * 3. Coverage: the share of obligations linked to public companies, and the share in the
 *    Unclassified sector.
 *
 * Fails (exit code, Sentry) when more than 1% of sampled awards differ by more than 1% of their
 * value, or any company total is off by more than $1, after recording the run.
 */

const TOP_AWARDS = 50;
const RANDOM_AWARDS = 150;
const TOP_COMPANIES = 50;

interface OurAward {
  id: string;
  total: string;
  uei: string | null;
  agency: string | null;
  naics: string | null;
  category: string;
}

export interface ReconcileResult {
  runId: string;
  awardsChecked: number;
  awardMismatches: number;
  companiesChecked: number;
  companyMismatches: number;
}

export async function reconcile(
  opts: {
    log?: Logger;
    fetch?: (id: string) => Promise<UsaAwardDetail | null>;
    /** Sum of an award's transaction obligations since a date, per USAspending (null: not found). */
    fetchTransactions?: (id: string, since: string) => Promise<number | null>;
    now?: Date;
    sample?: { top: number; random: number };
  } = {},
): Promise<ReconcileResult> {
  const log = opts.log ?? consoleLogger;
  const fetchOne = opts.fetch ?? fetchAward;
  const fetchTx = opts.fetchTransactions ?? fetchTransactionSum;
  const now = opts.now ?? new Date();
  const sample = opts.sample ?? { top: TOP_AWARDS, random: RANDOM_AWARDS };
  let result = null as ReconcileResult | null;
  let failure = null as string | null;

  await runChunk(
    { job: "reconcile", chunkKey: now.toISOString(), params: sample, force: true, attempts: 1, log },
    async ({ client, stats }) => {
      const { rows: run } = await client.query<{ id: string }>(
        `INSERT INTO "DataQualityRun" (id, "startedAt") VALUES (gen_random_uuid()::text, $1) RETURNING id`,
        [now],
      );
      const runId = run[0].id;
      const problem = (kind: string, item: string, field: string, ours: unknown, theirs: unknown, status: string) =>
        client.query(
          `INSERT INTO "DataQualityCheck" (id, "runId", kind, item, field, ours, theirs, status)
           VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7)`,
          [runId, kind, item, field, ours === null || ours === undefined ? null : String(ours), theirs === null || theirs === undefined ? null : String(theirs), status],
        );

      // 1. Awards vs USAspending.
      const { rows: awards } = await client.query<OurAward>(
        `WITH pick AS (
           (SELECT id FROM "Award" ORDER BY abs("totalObligated") DESC LIMIT $1)
           UNION
           (SELECT id FROM "Award" ORDER BY random() LIMIT $2)
         )
         SELECT a.id, a."totalObligated"::text AS total, r.uei, a."awardingAgencyCode" AS agency, a."naicsCode" AS naics, a.category::text AS category
         FROM pick JOIN "Award" a ON a.id = pick.id LEFT JOIN "Recipient" r ON r.id = a."recipientId"`,
        [sample.top, sample.random],
      );
      let awardMismatches = 0;
      let bigMismatches = 0;
      let txMismatches = 0;
      // Transactions are compared over the history we load (company totals are built from them):
      // from the first month the backfill completed. Stray older rows (late edits to old awards
      // arrive through the daily load) don't mean we hold the full history before that.
      const { rows: first } = await client.query<{ since: string | null }>(
        `SELECT MIN(substring("chunkKey" from '^(?:contracts|assistance):(\\d{4}-\\d{2})')) || '-01' AS since
         FROM "IngestionRun" WHERE job = 'usaspending_backfill' AND status = 'SUCCEEDED' AND "chunkKey" !~ ':partial:'`,
      );
      const since = first[0]?.since ?? null;
      for (const a of awards) {
        stats.rowsRead++;
        let theirs: UsaAwardDetail | null;
        try {
          theirs = await fetchOne(a.id);
        } catch (err) {
          log.error(`award ${a.id}: ${err instanceof Error ? err.message : err}`);
          continue;
        }
        if (!theirs) {
          awardMismatches++;
          await problem("award", a.id, "exists", "yes", "not found", "missing");
          continue;
        }
        let mismatch = false;
        const ours = Number(a.total);
        const their = Number(theirs.total_obligation ?? NaN);
        if (Number.isFinite(their) && Math.abs(ours - their) > 1) {
          mismatch = true;
          if (Math.abs(ours - their) > Math.abs(their) * 0.01) {
            bigMismatches++;
            log.info(`award ${a.id} (${a.category}): ours ${ours}, USAspending ${their}`);
          }
          await client.query(`UPDATE "Award" SET "totalObligated" = $2, "updatedAt" = now() WHERE id = $1`, [a.id, their]);
          await problem("award", a.id, "totalObligated", ours, their, "fixed");
        }
        const theirUei = theirs.recipient?.recipient_uei ?? null;
        if (a.uei && theirUei && a.uei !== theirUei) {
          mismatch = true;
          await problem("award", a.id, "recipientUei", a.uei, theirUei, "mismatch");
        }
        const theirAgency = theirs.awarding_agency?.toptier_agency?.code ?? null;
        if (a.agency && theirAgency && a.agency !== theirAgency) {
          mismatch = true;
          await problem("award", a.id, "awardingAgency", a.agency, theirAgency, "mismatch");
        }
        const theirNaics = theirs.naics_hierarchy?.base_code?.code ?? null;
        if (a.naics && theirNaics && a.naics !== theirNaics) {
          mismatch = true;
          await problem("award", a.id, "naics", a.naics, theirNaics, "mismatch");
        }
        if (since) {
          try {
            const theirTx = await fetchTx(a.id, since);
            const { rows: tx } = await client.query<{ sum: string | null }>(
              `SELECT SUM(obligation)::text AS sum FROM "AwardTransaction" WHERE "awardId" = $1 AND "actionDate" >= $2::date`,
              [a.id, since],
            );
            const ourTx = Number(tx[0]?.sum ?? 0);
            if (theirTx !== null && Math.abs(ourTx - theirTx) > Math.max(1, Math.abs(theirTx) * 0.01)) {
              mismatch = true;
              txMismatches++;
              log.info(`award ${a.id} transactions since ${since}: ours ${ourTx}, USAspending ${theirTx}`);
              await problem("award", a.id, "transactionsSince", ourTx, theirTx, "mismatch");
            }
          } catch (err) {
            log.error(`award ${a.id} transactions: ${err instanceof Error ? err.message : err}`);
          }
        }
        if (mismatch) awardMismatches++;
      }

      // 2. Company totals vs transactions (realtime view, last 12 full months + this one).
      const since12 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
      const { rows: companies } = await client.query<{ cik: string; ticker: string; rolled: string; recomputed: string }>(
        `WITH rolled AS (
           SELECT "companyCik" AS cik, SUM(obligated) AS total FROM "CompanyAwardMonthly"
           WHERE view = 'REALTIME' AND "agencyCode" = 'ALL' AND category = 'ALL' AND NOT "includesPossible" AND month >= $1::date
           GROUP BY 1 ORDER BY abs(SUM(obligated)) DESC LIMIT $2
         )
         SELECT r.cik, c.ticker, r.total::text AS rolled,
                COALESCE((SELECT SUM(t.obligation) FROM "TickerMatch" tm
                          JOIN "Award" a ON a."recipientId" = tm."recipientId"
                          JOIN "AwardTransaction" t ON t."awardId" = a.id
                          WHERE tm."companyCik" = r.cik AND ${CONFIRMED_SQL} AND t."actionDate" >= $1::date), 0)::text AS recomputed
         FROM rolled r JOIN "Company" c ON c.cik = r.cik`,
        [since12, TOP_COMPANIES],
      );
      let companyMismatches = 0;
      for (const c of companies) {
        if (Math.abs(Number(c.rolled) - Number(c.recomputed)) > 1) {
          companyMismatches++;
          await problem("company", c.ticker, "last12", c.rolled, c.recomputed, "mismatch");
        }
      }

      // 3. Coverage shares (last 24 months).
      const since24 = new Date(Date.UTC(now.getUTCFullYear() - 2, now.getUTCMonth(), 1));
      const { rows: cov } = await client.query<{ public_share: string | null; unclassified_share: string | null }>(
        `WITH t AS (
           SELECT t.obligation, a.id AS award_id,
                  EXISTS (SELECT 1 FROM "TickerMatch" tm WHERE tm."recipientId" = a."recipientId" AND ${CONFIRMED_SQL}) AS linked
           FROM "AwardTransaction" t JOIN "Award" a ON a.id = t."awardId" WHERE t."actionDate" >= $1::date AND t.obligation > 0
         )
         SELECT (SUM(obligation) FILTER (WHERE linked) / NULLIF(SUM(obligation), 0))::text AS public_share,
                (SUM(obligation) FILTER (WHERE EXISTS (SELECT 1 FROM "AwardProgram" ap WHERE ap."awardId" = t.award_id AND ap."programSlug" = 'sector-unclassified'))
                   / NULLIF(SUM(obligation), 0))::text AS unclassified_share
         FROM t`,
        [since24],
      );

      // Where Unclassified money comes from, and the public share of business money only
      // (most $100M+ money goes to states, universities and nonprofits). Printed only.
      const { rows: uncl } = await client.query<{ agency: string | null; category: string; total: string }>(
        `SELECT a."awardingAgencyCode" AS agency, a.category::text AS category, SUM(t.obligation)::text AS total
         FROM "AwardProgram" ap JOIN "Award" a ON a.id = ap."awardId" JOIN "AwardTransaction" t ON t."awardId" = a.id
         WHERE ap."programSlug" = 'sector-unclassified' AND t."actionDate" >= $1::date AND t.obligation > 0
         GROUP BY 1, 2 ORDER BY SUM(t.obligation) DESC LIMIT 15`,
        [since24],
      );
      log.info("unclassified money by awarding agency and category (last 24 months):");
      for (const u of uncl) log.info(`  agency ${u.agency ?? "-"} | ${u.category} | ${Math.round(Number(u.total) / 1e6)}M`);
      const { rows: biz } = await client.query<{ share: string | null }>(
        `SELECT (SUM(t.obligation) FILTER (WHERE EXISTS (SELECT 1 FROM "TickerMatch" tm WHERE tm."recipientId" = r.id AND ${CONFIRMED_SQL}))
                 / NULLIF(SUM(t.obligation), 0))::text AS share
         FROM "AwardTransaction" t JOIN "Award" a ON a.id = t."awardId" JOIN "Recipient" r ON r.id = a."recipientId"
         WHERE t."actionDate" >= $1::date AND t.obligation > 0 AND r."recipientType" IN ('BUSINESS', 'UNKNOWN')`,
        [since24],
      );
      log.info(`public share of money to businesses: ${biz[0]?.share}`);

      // 4. The largest recipients with no confirmed company link, for review (printed only).
      const { rows: unlinked } = await client.query<{ name: string; uei: string | null; parent: string | null; total: string; suggestion: string | null }>(
        `SELECT r.name, r.uei, r."parentName" AS parent, SUM(t.obligation)::text AS total,
                (SELECT c.ticker || ' ' || round(tm.confidence::numeric, 2) FROM "TickerMatch" tm JOIN "Company" c ON c.cik = tm."companyCik"
                  WHERE tm."recipientId" = r.id) AS suggestion
         FROM "Recipient" r JOIN "Award" a ON a."recipientId" = r.id JOIN "AwardTransaction" t ON t."awardId" = a.id
         WHERE t."actionDate" >= $1::date AND r."recipientType" IN ('BUSINESS', 'UNKNOWN')
           AND NOT EXISTS (SELECT 1 FROM "TickerMatch" tm WHERE tm."recipientId" = r.id AND ${CONFIRMED_SQL})
         GROUP BY r.id ORDER BY SUM(t.obligation) DESC LIMIT 40`,
        [since24],
      );
      log.info("largest business recipients with no confirmed company link (last 24 months):");
      for (const u of unlinked) {
        log.info(`  ${u.name} | UEI ${u.uei ?? "-"} | parent ${u.parent ?? "-"} | ${Math.round(Number(u.total) / 1e6)}M | possible: ${u.suggestion ?? "-"}`);
      }

      await client.query(
        `UPDATE "DataQualityRun" SET "finishedAt" = now(), "awardsChecked" = $2, "awardMismatches" = $3,
           "companiesChecked" = $4, "companyMismatches" = $5, "publicShare" = $6, "unclassifiedShare" = $7 WHERE id = $1`,
        [runId, awards.length, awardMismatches, companies.length, companyMismatches, cov[0]?.public_share ?? null, cov[0]?.unclassified_share ?? null],
      );
      stats.rowsUpserted = awardMismatches + companyMismatches;
      result = { runId, awardsChecked: awards.length, awardMismatches, companiesChecked: companies.length, companyMismatches };
      log.info(
        `reconcile: ${awards.length} awards checked, ${awardMismatches} differed (${bigMismatches} totals by >1%, ${txMismatches} transaction sums by >1%); ` +
          `${companies.length} company totals checked, ${companyMismatches} differed; public share ${cov[0]?.public_share}, unclassified ${cov[0]?.unclassified_share}`,
      );
      if (awards.length && bigMismatches / awards.length > 0.01) failure = `${bigMismatches} of ${awards.length} sampled award totals differ from USAspending by more than 1%`;
      if (awards.length && txMismatches / awards.length > 0.01)
        failure = `${failure ? failure + "; " : ""}${txMismatches} of ${awards.length} sampled awards' transactions differ from USAspending by more than 1%`;
      if (companyMismatches) failure = `${failure ? failure + "; " : ""}${companyMismatches} company totals don't match their transactions`;
    },
  );
  if (failure) throw new Error(failure);
  return result!;
}
