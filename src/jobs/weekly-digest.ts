import { featureConfig } from "@/config/features";
import { FREE_TIER_DELAY_DAYS } from "@/config/plans";
import { sendEmail, type EmailMessage } from "@/lib/email/send";
import { weeklyDigestEmail, type DigestAward } from "@/lib/email/templates";
import { displayCompanyName } from "@/lib/format";
import { CONFIRMED_SQL } from "@/lib/mapping/sql";
import { consoleLogger, runChunk, type Logger } from "./runner";

const DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The free weekly email: the largest award transactions to public companies (confirmed links)
 * that reached the free site in the last 7 days, i.e. published FREE_TIER_DELAY_DAYS + 7 to
 * FREE_TIER_DELAY_DAYS days ago, so the email never shows more than the free site does. Sent to
 * confirmed subscribers who haven't had one in 6 days, so a re-run or a second run in the
 * same week doesn't email anyone twice.
 */
export async function weeklyDigest(
  opts: { log?: Logger; now?: Date; send?: (msg: EmailMessage) => Promise<void>; sendGapMs?: number } = {},
) {
  const log = opts.log ?? consoleLogger;
  const now = opts.now ?? new Date();
  const send = opts.send ?? sendEmail;
  const gap = opts.sendGapMs ?? featureConfig.digest.sendGapMs;
  const to = new Date(now.getTime() - FREE_TIER_DELAY_DAYS * DAY);
  const from = new Date(to.getTime() - 7 * DAY);

  await runChunk(
    { job: "weekly_digest", chunkKey: now.toISOString().slice(0, 10), params: { from, to }, force: true, attempts: 1, log },
    async ({ client, stats }) => {
      const { rows } = await client.query<Omit<DigestAward, "obligation"> & { obligation: string }>(
        `SELECT * FROM (
           SELECT DISTINCT ON (t.id) c.ticker, c.name AS "companyName", t.obligation::text AS obligation, t."actionDate",
                  COALESCE(sa.name, ag.name) AS "agencyName", COALESCE(t.description, a.description) AS description
           FROM "AwardTransaction" t
           JOIN "Award" a ON a.id = t."awardId"
           JOIN "TickerMatch" tm ON tm."recipientId" = a."recipientId" AND ${CONFIRMED_SQL}
           JOIN "Company" c ON c.cik = tm."companyCik"
           LEFT JOIN "Agency" ag ON ag.code = a."awardingAgencyCode"
           LEFT JOIN "SubAgency" sa ON sa.code = a."awardingSubCode"
           WHERE t."availableAt" > $1 AND t."availableAt" <= $2 AND t.obligation > 0 AND c.ticker NOT LIKE 'X:%'
           ORDER BY t.id
         ) x ORDER BY x.obligation::numeric DESC LIMIT $3`,
        [from, to, featureConfig.digest.maxAwards],
      );
      const awards: DigestAward[] = rows.map((r) => ({ ...r, companyName: displayCompanyName(r.companyName), obligation: Number(r.obligation) }));
      if (!awards.length) {
        log.info("no new awards for the weekly email; nothing sent");
        return;
      }
      const weekLabel = `week of ${from.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`;

      const { rows: subs } = await client.query<{ id: string; email: string; token: string }>(
        `SELECT id, email, token FROM "DigestSubscriber"
         WHERE "confirmedAt" IS NOT NULL AND "unsubscribedAt" IS NULL
           AND ("lastDigestSentAt" IS NULL OR "lastDigestSentAt" < $1::timestamptz - interval '6 days')
         ORDER BY "createdAt"`,
        [now],
      );
      stats.rowsRead = subs.length;
      for (const [i, s] of subs.entries()) {
        if (i > 0 && gap) await sleep(gap);
        try {
          await send(weeklyDigestEmail(s.email, s.token, awards, weekLabel));
          await client.query(`UPDATE "DigestSubscriber" SET "lastDigestSentAt" = $2 WHERE id = $1`, [s.id, now]);
          stats.rowsUpserted++;
        } catch (err) {
          stats.rowsSkipped++;
          log.error(`weekly email to subscriber ${s.id} failed: ${err instanceof Error ? err.message : err}`);
        }
      }
      if (stats.rowsSkipped && !stats.rowsUpserted) throw new Error(`all ${stats.rowsSkipped} weekly emails failed`);
      log.info(`weekly email: ${awards.length} awards sent to ${stats.rowsUpserted} subscribers`);
    },
  );
}
