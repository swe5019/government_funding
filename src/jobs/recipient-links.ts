import { recipientLinks, type RecipientLink } from "@/config/recipient-links";
import { COMPANY_ROLLUP_DELETE, COMPANY_ROLLUP_INSERT } from "@/lib/mapping/sql";
import { FREE_TIER_DELAY_DAYS } from "@/config/plans";
import { consoleLogger, runChunk, type Logger } from "./runner";

/**
 * Apply the hand-entered links in src/config/recipient-links.ts as reviewed matches, then
 * rebuild the affected companies' totals. Links to unknown recipients or tickers are logged
 * and skipped. Idempotent.
 */
export async function applyRecipientLinks(opts: { log?: Logger; links?: RecipientLink[] } = {}) {
  const log = opts.log ?? consoleLogger;
  const links = opts.links ?? recipientLinks;
  if (!links.length) return;
  await runChunk(
    { job: "recipient_links", chunkKey: new Date().toISOString(), params: { links: links.length }, force: true, attempts: 1, log },
    async ({ client, stats }) => {
      const ciks = new Set<string>();
      for (const l of links) {
        stats.rowsRead++;
        const { rows: rec } = await client.query<{ id: string; name: string }>(`SELECT id, name FROM "Recipient" WHERE uei = $1`, [l.uei]);
        const { rows: co } = await client.query<{ cik: string }>(
          `SELECT cik FROM "Company" WHERE ticker = $1 OR $1 = ANY(tickers) ORDER BY (ticker = $1) DESC LIMIT 1`,
          [l.ticker],
        );
        if (!rec.length || !co.length) {
          stats.rowsSkipped++;
          log.error(`recipient link ${l.uei} -> ${l.ticker}: ${!rec.length ? "recipient not in the data" : "ticker not found"}`);
          continue;
        }
        const evidence = { root: { id: rec[0].id, name: rec[0].name }, reason: `config: ${l.reason}`, verifiedAt: l.verifiedAt };
        const res = await client.query(
          `INSERT INTO "TickerMatch" ("recipientId", "companyCik", confidence, method, status, "parentRecipientId", evidence, notes, "reviewedAt", "updatedAt")
           VALUES ($1, $2, 1, 'MANUAL', 'CORRECTED', $1, $3, $4, now(), now())
           ON CONFLICT ("recipientId") DO UPDATE SET "companyCik" = EXCLUDED."companyCik", confidence = 1, method = 'MANUAL',
             status = 'CORRECTED', evidence = EXCLUDED.evidence, notes = EXCLUDED.notes, "reviewedAt" = now(), "updatedAt" = now()
           WHERE "TickerMatch"."companyCik" IS DISTINCT FROM EXCLUDED."companyCik" OR "TickerMatch".status <> 'CORRECTED'`,
          [rec[0].id, co[0].cik, JSON.stringify(evidence), `config link: ${l.reason}`],
        );
        if (res.rowCount) {
          stats.rowsUpserted++;
          ciks.add(co[0].cik);
          await client.query(
            `INSERT INTO "AuditLog" (id, action, entity, "entityId", after, "createdAt")
             VALUES (gen_random_uuid()::text, 'ticker_match.config_link', 'TickerMatch', $1, $2, now())`,
            [rec[0].id, JSON.stringify({ companyCik: co[0].cik, ticker: l.ticker, reason: l.reason })],
          );
        }
      }
      if (ciks.size) {
        const cutoff = new Date(Date.now() - FREE_TIER_DELAY_DAYS * 86_400_000);
        await client.query(COMPANY_ROLLUP_DELETE, [[...ciks]]);
        await client.query(COMPANY_ROLLUP_INSERT, [cutoff, [...ciks]]);
      }
      log.info(`recipient links: ${stats.rowsUpserted} applied, ${stats.rowsSkipped} skipped`);
    },
  );
}
