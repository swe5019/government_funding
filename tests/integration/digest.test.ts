import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Free weekly email: double opt-in, unsubscribe and the weekly send. Needs TEST_DATABASE_URL. */
const url = process.env.TEST_DATABASE_URL;
const fixtures = path.join(__dirname, "..", "fixtures");
const silent = { info: () => {}, error: () => {} };

const sent: { to: string; subject: string; text: string; headers?: Record<string, string> }[] = [];
vi.mock("@/lib/email/send", async (orig) => ({
  ...(await orig<typeof import("@/lib/email/send")>()),
  sendEmail: vi.fn(async (msg: { to: string; subject: string; text: string }) => {
    sent.push(msg);
  }),
}));

describe.skipIf(!url)("free weekly email (integration)", async () => {
  process.env.DIRECT_URL = url;
  process.env.DATABASE_URL = url;
  const { jobPool, closeJobPool } = await import("@/jobs/runner");
  const { usaspendingLoadLocal } = await import("@/jobs/usaspending");
  const { rollupRecipients } = await import("@/jobs/rollup");
  const { edgarCompanies } = await import("@/jobs/edgar-companies");
  const { matchTickers } = await import("@/jobs/match-tickers");
  const { weeklyDigest } = await import("@/jobs/weekly-digest");
  const digest = await import("@/lib/digest");
  const { prisma } = await import("@/lib/db");
  const q = (sql: string, params: unknown[] = []) => jobPool().query(sql, params);
  const tokenOf = async (email: string) => (await prisma.digestSubscriber.findUniqueOrThrow({ where: { email } })).token;

  beforeAll(async () => {
    await q(`TRUNCATE "DigestSubscriber", "AwardProgram", "TickerMatch", "CompanyAwardMonthly", "CompanyAlias", "Company",
             "AuditLog", "AwardTransaction", "Award", "RecipientAwardMonthly", "Recipient", "SubAgency", "Agency",
             "IngestionRun", "DataFreshness" CASCADE`);
    for (const f of ["All_Contracts_PrimeTransactions_sample_1.csv", "All_Assistance_PrimeTransactions_sample_1.csv"]) {
      await usaspendingLoadLocal(path.join(fixtures, f), { log: silent });
    }
    await edgarCompanies({ file: path.join(fixtures, "company_tickers_exchange.json"), log: silent });
    await rollupRecipients({ full: true, log: silent });
    await matchTickers({ full: true, log: silent });
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await closeJobPool();
  });

  it("signs up with a confirmation email, throttles re-sends and reports already-subscribed", async () => {
    expect(await digest.subscribeToDigest({ email: " Reader@Example.com ", source: "home" })).toBe("confirmation_sent");
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("reader@example.com");
    const token = await tokenOf("reader@example.com");
    expect(sent[0].text).toContain(`/digest/confirm/${token}`);

    expect(await digest.subscribeToDigest({ email: "reader@example.com", source: "home" })).toBe("recently_sent");
    expect(sent).toHaveLength(1);

    expect(await digest.confirmDigest(token)).toBe("reader@example.com");
    expect(await digest.subscribeToDigest({ email: "reader@example.com", source: "home" })).toBe("already_subscribed");
    expect(await digest.confirmDigest("not-a-token")).toBeNull();
    expect(digest.digestInput.safeParse({ email: "nope", source: null }).success).toBe(false);
  });

  it("sends the weekly email to confirmed subscribers only, once a week, with one-click unsubscribe", async () => {
    await digest.subscribeToDigest({ email: "pending@example.com", source: "rankings" }); // never confirms
    sent.length = 0;
    // Published 10 days ago: on the free site (7-day delay) within the last week.
    await q(`UPDATE "AwardTransaction" SET "availableAt" = now() - interval '10 days'`);

    await weeklyDigest({ log: silent, sendGapMs: 0 });
    expect(sent.map((m) => m.to)).toEqual(["reader@example.com"]);
    expect(sent[0].text).toMatch(/LMT/);
    expect(sent[0].headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const token = await tokenOf("reader@example.com");
    expect(sent[0].headers?.["List-Unsubscribe"]).toContain(token);

    await weeklyDigest({ log: silent, sendGapMs: 0 }); // same week: nobody twice
    expect(sent).toHaveLength(1);

    expect(await digest.unsubscribeDigest(token)).toBe("reader@example.com");
    await weeklyDigest({ log: silent, sendGapMs: 0, now: new Date(Date.now() + 8 * 86_400_000) });
    expect(sent).toHaveLength(1);

    const summary = await digest.getDigestSummary();
    expect(summary).toMatchObject({ confirmed: 0, pending: 1, unsubscribed: 1 });
  });

  it("sends nothing in a week without new awards", async () => {
    await digest.subscribeToDigest({ email: "second@example.com", source: null });
    await digest.confirmDigest(await tokenOf("second@example.com"));
    sent.length = 0;
    await q(`UPDATE "AwardTransaction" SET "availableAt" = now() - interval '60 days'`);
    await weeklyDigest({ log: silent, sendGapMs: 0 });
    expect(sent).toHaveLength(0);
  });
});
