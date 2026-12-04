import { jobPool, type Logger, consoleLogger } from "./runner";

/**
 * Read-only diagnostics for data-quality work: for each UEI, the recipient's parent fields, the
 * companies its parent name matches exactly, and its stored ticker match with evidence; then the
 * award problems recorded by the last two reconcile runs.
 */
export async function explain(opts: { ueis: string[]; log?: Logger }) {
  const log = opts.log ?? consoleLogger;
  const q = async <T>(sql: string, params: unknown[] = []) => (await jobPool().query(sql, params)).rows as T[];

  for (const uei of opts.ueis) {
    const [r] = await q<Record<string, unknown>>(
      `SELECT id, name, "normalizedName", "parentUei", "parentName", "ultimateParentUei", "recipientType"::text FROM "Recipient" WHERE uei = $1`,
      [uei],
    );
    if (!r) {
      log.info(`${uei}: not in the data`);
      continue;
    }
    log.info(`${uei}: ${JSON.stringify(r)}`);
    for (const p of [r.parentUei, r.ultimateParentUei]) {
      if (!p || p === r.id) continue;
      const [pr] = await q<Record<string, unknown>>(`SELECT id, name, "parentUei", "parentName", "ultimateParentUei" FROM "Recipient" WHERE id = $1`, [p]);
      log.info(`  parent node ${p}: ${pr ? JSON.stringify(pr) : "not a recipient"}`);
    }
    const [m] = await q<Record<string, unknown>>(
      `SELECT tm."companyCik", c.ticker, tm.confidence, tm.method::text, tm.status::text, tm."parentRecipientId", tm.evidence
       FROM "TickerMatch" tm LEFT JOIN "Company" c ON c.cik = tm."companyCik" WHERE tm."recipientId" = $1`,
      [r.id],
    );
    log.info(`  match: ${m ? JSON.stringify(m) : "none"}`);
  }

  const runs = await q<{ id: string; startedAt: Date }>(`SELECT id, "startedAt" FROM "DataQualityRun" ORDER BY "startedAt" DESC LIMIT 2`);
  for (const run of runs) {
    const checks = await q<Record<string, unknown>>(
      `SELECT kind, item, field, ours, theirs, status FROM "DataQualityCheck" WHERE "runId" = $1 ORDER BY kind, item`,
      [run.id],
    );
    log.info(`reconcile run ${run.startedAt.toISOString()}: ${checks.length} problems`);
    for (const c of checks) log.info(`  ${c.kind} ${c.item} ${c.field}: ours ${c.ours} | theirs ${c.theirs} | ${c.status}`);
  }
}
