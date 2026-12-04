import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** Sectors cover every award exactly once; reconcile finds and fixes differences. Needs TEST_DATABASE_URL. */
const url = process.env.TEST_DATABASE_URL;
const fixtures = path.join(__dirname, "..", "fixtures");
const silent = { info: () => {}, error: () => {} };

describe.skipIf(!url)("coverage and reconciliation (integration)", async () => {
  process.env.DIRECT_URL = url;
  process.env.DATABASE_URL = url;
  const { jobPool, closeJobPool } = await import("@/jobs/runner");
  const { usaspendingLoadLocal } = await import("@/jobs/usaspending");
  const { rollupRecipients } = await import("@/jobs/rollup");
  const { edgarCompanies } = await import("@/jobs/edgar-companies");
  const { matchTickers } = await import("@/jobs/match-tickers");
  const { rollupCompanies } = await import("@/jobs/rollup-companies");
  const { tagPrograms } = await import("@/jobs/tag-programs");
  const { reconcile } = await import("@/jobs/reconcile");
  const { applyRecipientLinks } = await import("@/jobs/recipient-links");
  const { prisma } = await import("@/lib/db");
  const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await jobPool().query(sql, params)).rows as T[];

  beforeAll(async () => {
    await q(`TRUNCATE "DataQualityRun", "AwardProgram", "Program", "TickerMatch", "CompanyAwardMonthly", "CompanyAlias", "Company",
             "AwardTransaction", "Award", "RecipientAwardMonthly", "Recipient", "IngestionRun", "DataFreshness" CASCADE`);
    for (const f of ["All_Contracts_PrimeTransactions_sample_1.csv", "All_Assistance_PrimeTransactions_sample_1.csv"]) {
      await usaspendingLoadLocal(path.join(fixtures, f), { log: silent });
    }
    await edgarCompanies({ file: path.join(fixtures, "company_tickers_exchange.json"), log: silent });
    await rollupRecipients({ full: true, log: silent });
    await matchTickers({ full: true, log: silent });
    await rollupCompanies({ log: silent });
    await tagPrograms({ log: silent });
    // The transaction check starts at the first completed backfill month.
    await q(`INSERT INTO "IngestionRun" (id, job, "chunkKey", params, status) VALUES
             ('bf1', 'usaspending_backfill', 'contracts:2000-01', '{}', 'SUCCEEDED'),
             ('bf2', 'usaspending_backfill', 'contracts:1999-12:partial:2000-01-01', '{}', 'SUCCEEDED')`);
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await closeJobPool();
  });

  it("puts every award in exactly one sector, so sector totals add up to the whole", async () => {
    const [counts] = await q<{ awards: string; with_one: string; with_many: string }>(
      `SELECT (SELECT COUNT(*) FROM "Award")::text AS awards,
              (SELECT COUNT(*) FROM (SELECT "awardId" FROM "AwardProgram" WHERE "programSlug" LIKE 'sector-%' GROUP BY 1 HAVING COUNT(*) = 1) x)::text AS with_one,
              (SELECT COUNT(*) FROM (SELECT "awardId" FROM "AwardProgram" WHERE "programSlug" LIKE 'sector-%' GROUP BY 1 HAVING COUNT(*) > 1) x)::text AS with_many`,
    );
    expect(Number(counts.awards)).toBeGreaterThan(0);
    expect(counts.with_one).toBe(counts.awards);
    expect(counts.with_many).toBe("0");
    const [sums] = await q<{ total: string; by_sector: string }>(
      `SELECT (SELECT SUM(obligation) FROM "AwardTransaction")::text AS total,
              (SELECT SUM(t.obligation) FROM "AwardTransaction" t JOIN "AwardProgram" ap ON ap."awardId" = t."awardId" AND ap."programSlug" LIKE 'sector-%')::text AS by_sector`,
    );
    expect(Number(sums.by_sector)).toBeCloseTo(Number(sums.total), 2);
    // A Lockheed missile contract (NAICS 3364xx) lands in aerospace & defense, not broad manufacturing.
    const lmt = await q<{ slug: string }>(
      `SELECT ap."programSlug" AS slug FROM "AwardProgram" ap JOIN "Award" a ON a.id = ap."awardId"
       WHERE a."naicsCode" LIKE '3364%' AND ap."programSlug" LIKE 'sector-%'`,
    );
    for (const r of lmt) expect(r.slug).toBe("sector-aerospace-defense");
  });

  it("reconcile: matching awards pass, a stale total is fixed and recorded, company totals match", async () => {
    const awards = await q<{ id: string; total: string }>(`SELECT id, "totalObligated"::text AS total FROM "Award" ORDER BY id`);
    const stale = awards[0];
    const result = await reconcile({
      log: silent,
      sample: { top: 1000, random: 0 },
      fetch: async (id) => {
        const a = awards.find((x) => x.id === id)!;
        return { total_obligation: id === stale.id ? Number(a.total) + 5_000_000 : Number(a.total) };
      },
      fetchTransactions: async (id, since) =>
        Number((await q<{ s: string | null }>(`SELECT COALESCE(SUM(obligation), 0)::text AS s FROM "AwardTransaction" WHERE "awardId" = $1 AND "actionDate" >= $2::date`, [id, since]))[0].s),
    }).catch((e: Error) => e);
    // One award in a small sample differs by >1%, so the run is recorded and then reported as a failure.
    expect(result).toBeInstanceOf(Error);
    const run = await prisma.dataQualityRun.findFirstOrThrow({ orderBy: { startedAt: "desc" }, include: { checks: true } });
    expect(run.awardsChecked).toBe(awards.length);
    expect(run.awardMismatches).toBe(1);
    expect(run.companyMismatches).toBe(0);
    expect(run.checks).toEqual([expect.objectContaining({ kind: "award", item: stale.id, field: "totalObligated", status: "fixed" })]);
    const [fixed] = await q<{ total: string }>(`SELECT "totalObligated"::text AS total FROM "Award" WHERE id = $1`, [stale.id]);
    expect(Number(fixed.total)).toBeCloseTo(Number(stale.total) + 5_000_000, 2);
    expect(Number(run.publicShare)).toBeGreaterThan(0);

    const clean = await reconcile({
      log: silent,
      sample: { top: 1000, random: 0 },
      fetch: async (id) => ({ total_obligation: Number((await q<{ total: string }>(`SELECT "totalObligated"::text AS total FROM "Award" WHERE id = $1`, [id]))[0].total) }),
      fetchTransactions: async (id, since) =>
        Number((await q<{ s: string | null }>(`SELECT COALESCE(SUM(obligation), 0)::text AS s FROM "AwardTransaction" WHERE "awardId" = $1 AND "actionDate" >= $2::date`, [id, since]))[0].s),
    });
    expect(clean.awardMismatches).toBe(0);

    // Transactions USAspending no longer has (deleted or corrected upstream) are flagged, not fixed.
    const drift = await reconcile({
      log: silent,
      sample: { top: 1000, random: 0 },
      fetch: async (id) => ({ total_obligation: Number((await q<{ total: string }>(`SELECT "totalObligated"::text AS total FROM "Award" WHERE id = $1`, [id]))[0].total) }),
      fetchTransactions: async (id, since) => {
        const [{ s }] = await q<{ s: string }>(`SELECT COALESCE(SUM(obligation), 0)::text AS s FROM "AwardTransaction" WHERE "awardId" = $1 AND "actionDate" >= $2::date`, [id, since]);
        return id === stale.id ? Number(s) / 2 : Number(s);
      },
    }).catch((e: Error) => e);
    expect(drift).toBeInstanceOf(Error);
    const driftRun = await prisma.dataQualityRun.findFirstOrThrow({ orderBy: { startedAt: "desc" }, include: { checks: true } });
    expect(driftRun.checks).toEqual([expect.objectContaining({ item: stale.id, field: "transactionsSince", status: "mismatch" })]);
  });

  it("hand-checked recipient links become reviewed matches and update company totals", async () => {
    const [rec] = await q<{ id: string; uei: string }>(
      `SELECT r.id, r.uei FROM "Recipient" r WHERE r.uei IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM "TickerMatch" tm WHERE tm."recipientId" = r.id AND tm."companyCik" IS NOT NULL) ORDER BY r.id LIMIT 1`,
    );
    expect(rec).toBeTruthy();
    const links = [
      { uei: rec.uei, recipientName: "test", ticker: "MU", reason: "test link", verifiedAt: "2026-12-05" },
      { uei: "NOPE00000000", recipientName: "missing", ticker: "MU", reason: "unknown recipient", verifiedAt: "2026-12-05" },
    ];
    await applyRecipientLinks({ log: silent, links });
    const [m] = await q<{ status: string; method: string; ticker: string }>(
      `SELECT tm.status, tm.method, c.ticker FROM "TickerMatch" tm JOIN "Company" c ON c.cik = tm."companyCik" WHERE tm."recipientId" = $1`,
      [rec.id],
    );
    expect(m).toEqual({ status: "CORRECTED", method: "MANUAL", ticker: "MU" });
    const [audit] = await q<{ n: string }>(`SELECT COUNT(*)::text AS n FROM "AuditLog" WHERE action = 'ticker_match.config_link' AND "entityId" = $1`, [rec.id]);
    expect(audit.n).toBe("1");
    await applyRecipientLinks({ log: silent, links }); // idempotent: no second audit entry
    const [again] = await q<{ n: string }>(`SELECT COUNT(*)::text AS n FROM "AuditLog" WHERE action = 'ticker_match.config_link' AND "entityId" = $1`, [rec.id]);
    expect(again.n).toBe("1");
  });
});

