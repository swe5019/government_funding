import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** share-counts job against a real Postgres, with SEC responses injected. Needs TEST_DATABASE_URL. */
const url = process.env.TEST_DATABASE_URL;
const silent = { info: () => {}, error: () => {} };

describe.skipIf(!url)("share counts (integration)", async () => {
  process.env.DIRECT_URL = url;
  process.env.DATABASE_URL = url;
  const { jobPool, closeJobPool } = await import("@/jobs/runner");
  const { shareCounts } = await import("@/jobs/share-counts");
  const { getShareHistory } = await import("@/lib/dilution");
  const { prisma } = await import("@/lib/db");
  const q = (sql: string, params: unknown[] = []) => jobPool().query(sql, params);

  beforeAll(async () => {
    await q(`TRUNCATE "ShareCount", "TickerMatch", "CompanyAwardMonthly", "Company" CASCADE`);
    await q(`INSERT INTO "Company" (cik, ticker, tickers, name, "isMajorExchange", "updatedAt")
             VALUES ('0001181412', 'SPCX', '{SPCX}', 'SpaceX', true, now()), ('0000000009', 'NOPE', '{NOPE}', 'Other', true, now()),
                    ('0002110105', 'QNT', '{QNT}', 'Quantinuum', true, now())`);
    // SPCX has award money; QNT is named in an announced federal deal; NOPE has neither.
    await q(`INSERT INTO "CompanyAwardMonthly" ("companyCik", view, month, "agencyCode", category, "includesPossible", obligated, "txCount")
             VALUES ('0001181412', 'DELAYED', '2026-01-01', 'ALL', 'ALL', false, 250000000, 1)`);
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await closeJobPool();
  });

  it("loads funded companies' history, keeps the newest filing per date, and survives a failing company", async () => {
    const calls: string[] = [];
    const fetch = async (cik: string) => {
      calls.push(cik);
      return [
        { asOf: "2026-08-01", shares: 13_100_000_000, form: "10-Q", filedAt: "2026-08-05", accession: "a1", concept: "dei:x" },
        { asOf: "2019-01-01", shares: 1, form: "10-K", filedAt: "2019-02-01", accession: "old", concept: "dei:x" }, // too old
      ];
    };
    await shareCounts({ log: silent, fetch });
    expect(calls.sort()).toEqual(["0001181412", "0002110105"]); // only companies with federal money
    await shareCounts({
      log: silent,
      fetch: async () => [{ asOf: "2026-08-01", shares: 13_200_000_000, form: "10-Q/A", filedAt: "2026-09-01", accession: "a2", concept: "dei:x" }],
    });
    const h = await getShareHistory("0001181412");
    expect(h.map((p) => [p.asOf.toISOString().slice(0, 10), p.shares, p.form])).toEqual([["2026-08-01", 13_200_000_000, "10-Q/A"]]);

    await expect(shareCounts({ log: silent, fetch: async () => { throw new Error("sec down"); } })).resolves.toBeUndefined();
  });
});
