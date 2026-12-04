import "dotenv/config";
import { parseArgs } from "node:util";
import { dataConfig } from "@/config/data";
import { sendAlerts } from "@/jobs/alerts";
import { syncAgencies } from "@/jobs/agencies";
import { dodAnnouncements } from "@/jobs/dod-announcements";
import { explain } from "@/jobs/explain";
import { dbStats } from "@/jobs/db-stats";
import { pruneAwards } from "@/jobs/prune-awards";
import { weeklyDigest } from "@/jobs/weekly-digest";
import { filingExcerpt } from "@/jobs/filing-excerpt";
import { shareCounts } from "@/jobs/share-counts";
import { reconcile } from "@/jobs/reconcile";
import { applyRecipientLinks } from "@/jobs/recipient-links";
import { edgarFilings } from "@/jobs/edgar-filings";
import { federalRegister } from "@/jobs/federal-register";
import { edgarCompanies } from "@/jobs/edgar-companies";
import { matchTickers } from "@/jobs/match-tickers";
import { syncPrices } from "@/jobs/prices";
import { rollupRecipients } from "@/jobs/rollup";
import { rollupCompanies } from "@/jobs/rollup-companies";
import { rollupSummaries } from "@/jobs/rollup-summaries";
import { closeJobPool, withJobLock } from "@/jobs/runner";
import { samOpportunities } from "@/jobs/sam-opportunities";
import { samParents } from "@/jobs/sam-parents";
import { tagPrograms } from "@/jobs/tag-programs";
import { USASPENDING_LOCK, usaspendingBackfill, usaspendingDaily, usaspendingLoadLocal } from "@/jobs/usaspending";
import { flushJobMonitoring, initJobMonitoring, reportJobError } from "@/lib/monitoring/jobs";
import type { FileKind } from "@/lib/sources/usaspending/rows";

const USAGE = `Usage: pnpm ingest <job> [options]

Jobs:
  usaspending-backfill   Load the last N years month by month (resumable)
      --years <n>          default from src/config/data.ts
      --month YYYY-MM      only this month
      --kind contracts|assistance
      --force              reload chunks that already succeeded
      --limit <rows>       stop after N rows per chunk (smoke test)
      --lite               the last 2 years only (src/config/data.ts liteBackfill)
      --min-award <usd>    only awards with at least this total obligation (default: the storage
                           cutoff in src/config/data.ts, $100M; 0 loads everything). Also applies to
                           usaspending-daily, usaspending-file and prune-awards
  usaspending-daily      Load records modified since the last load, then roll up
  usaspending-file <path> Load a local bulk-download .zip or .csv
      --kind contracts|assistance   required for a CSV whose name doesn't say
      --incremental        treat rows as newly published (availableAt = now)
  usaspending-agencies   Refresh agency names and abbreviations
  rollup                 Rebuild recipient aggregates (incremental)
      --full               rebuild everything
  edgar-companies        Load SEC registrants/tickers, then former names + SIC (needs SEC_USER_AGENT)
      --file <path>        read company_tickers_exchange.json from disk (skips per-company lookups)
      --limit <n>          max companies to enrich this run
  sam-parents            Fill ultimate parents from SAM.gov for top recipients (needs SAM_API_KEY)
  match-tickers          Match recipients to public companies, then roll up company totals
      --full               re-match every eligible recipient
  rollup-companies       Rebuild company totals from current matches
  tag-programs           Sync programs and themes (src/config/programs.ts, themes.ts), re-tag their
                         awards, and rebuild the grant program directory totals
  prices                 Fetch daily stock bars for linked companies (needs MARKET_DATA_PROVIDER)
  alerts                 Email watchlist alerts for newly published awards (Pro)
  dod-announcements      defense.gov daily contract announcements (RSS)
      --file <path>        parse a saved announcement page instead (with --date YYYY-MM-DD)
  sam-opportunities      SAM.gov contract award notices, last 7 days (needs SAM_API_KEY)
  federal-register       Federal Register rules/notices for configured programs
  edgar-filings          8-Ks (screened for contract language) and 10-K Exhibit 21 subsidiaries
  recipient-links        Apply hand-checked recipient -> company links (src/config/recipient-links.ts)
  reconcile              Check awards against USAspending and company totals against transactions (Sundays)
  share-counts           Shares outstanding history from SEC XBRL (weekly, Sundays)
  filing-excerpt <TICKERS> Read-only: offering filings, shares outstanding and prospectus excerpts
      --forms 424B4        prospectus form to excerpt   --terms "lock-up,..."  phrases to find
  weekly-digest          Free weekly email of the largest new awards to confirmed subscribers (Mondays)
  prune-awards           Delete stored awards below the storage cutoff, compact the tables, rebuild totals
  explain <UEIS>         Read-only: why recipients matched (or didn't), and the last reconcile problems
  db-stats               Read-only report: database size, largest tables, awards by size
      --limit <n>          max companies this run
`;

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      years: { type: "string" },
      month: { type: "string" },
      kind: { type: "string" },
      force: { type: "boolean" },
      limit: { type: "string" },
      incremental: { type: "boolean" },
      full: { type: "boolean" },
      file: { type: "string" },
      date: { type: "string" },
      lite: { type: "boolean" },
      "min-award": { type: "string" },
      forms: { type: "string" },
      terms: { type: "string" },
      window: { type: "string" },
      help: { type: "boolean" },
    },
  });
  const [job, arg] = positionals;
  if (!job || values.help) {
    console.log(USAGE);
    return;
  }
  initJobMonitoring(job);
  const kind = values.kind as FileKind | undefined;
  if (kind && kind !== "contracts" && kind !== "assistance") throw new Error(`bad --kind ${kind}`);
  const limit = values.limit ? Number(values.limit) : undefined;
  // Storage cutoff (src/config/data.ts); --min-award 0 loads everything.
  const minAward = values["min-award"] !== undefined ? Number(values["min-award"]) : dataConfig.minAwardUsd;
  if (!Number.isFinite(minAward) || minAward < 0) throw new Error(`bad --min-award ${values["min-award"]}`);

  switch (job) {
    case "usaspending-backfill":
      await syncAgencies();
      await withJobLock(USASPENDING_LOCK, () =>
        usaspendingBackfill({
          years: values.years ? Number(values.years) : values.lite ? dataConfig.liteBackfill.years : undefined,
          minAwardUsd: minAward || undefined,
          month: values.month,
          kinds: kind ? [kind] : undefined,
          force: values.force,
          limit,
        }),
      );
      await withJobLock("rollup", () => rollupRecipients());
      await withJobLock("programs", () => tagPrograms().then(() => rollupSummaries()));
      break;
    case "usaspending-daily":
      await syncAgencies();
      const daily = await withJobLock(USASPENDING_LOCK, () => usaspendingDaily({ limit, minAwardUsd: minAward }));
      for (const w of daily?.warnings ?? []) {
        softFailures.push("usaspending-daily (grants check)");
        reportJobError(new Error(w), "usaspending-daily");
      }
      await withJobLock("rollup", () => rollupRecipients());
      await withJobLock("programs", () => tagPrograms());
      await withJobLock("mapping", () => matchAndRollup(false));
      // After matching, so the directory's public-company totals reflect today's links.
      await withJobLock("programs", () => rollupSummaries());
      await withJobLock("prices", () => syncPrices());
      // Secondary sources: a failure in one is logged and doesn't stop the others or alerts.
      await soft("dod-announcements", () => withJobLock("dod", () => dodAnnouncements()));
      await soft("sam-opportunities", () => withJobLock("sam", () => samOpportunities()));
      await soft("federal-register", () => withJobLock("fedreg", () => federalRegister()));
      await soft("edgar-filings", () => withJobLock("edgar", () => edgarFilings()));
      await withJobLock("alerts", () => sendAlerts());
      break;
    case "usaspending-file":
      if (!arg) throw new Error("usaspending-file needs a path");
      await withJobLock(USASPENDING_LOCK, () => usaspendingLoadLocal(arg, { kind, limit, incremental: values.incremental, minAwardUsd: minAward || undefined }));
      await withJobLock("rollup", () => rollupRecipients());
      break;
    case "usaspending-agencies":
      await syncAgencies();
      break;
    case "rollup":
      await withJobLock("rollup", () => rollupRecipients({ full: values.full }));
      break;
    case "edgar-companies":
      await withJobLock("edgar", () => edgarCompanies({ file: values.file, limit }));
      break;
    case "sam-parents":
      await withJobLock("sam", () => samParents({ limit }));
      break;
    case "match-tickers":
      await withJobLock("mapping", () => matchAndRollup(values.full ?? false));
      break;
    case "rollup-companies":
      await withJobLock("mapping", () => rollupCompanies());
      break;
    case "tag-programs":
      await withJobLock("programs", () => tagPrograms().then(() => rollupSummaries()));
      break;
    case "prices":
      await withJobLock("prices", () => syncPrices({ limit }));
      break;
    case "alerts":
      await withJobLock("alerts", () => sendAlerts());
      break;
    case "dod-announcements":
      await withJobLock("dod", () => dodAnnouncements({ file: values.file, date: values.date }));
      break;
    case "sam-opportunities":
      await withJobLock("sam", () => samOpportunities());
      break;
    case "federal-register":
      await withJobLock("fedreg", () => federalRegister());
      break;
    case "edgar-filings":
      await withJobLock("edgar", () => edgarFilings({ limit }));
      break;
    case "prune-awards":
      // Deleted rows leave no trace for the incremental rollups, so rebuild everything after.
      await withJobLock(USASPENDING_LOCK, () => pruneAwards({ minAwardUsd: minAward }));
      await withJobLock("rollup", () => rollupRecipients({ full: true }));
      await withJobLock("mapping", () => rollupCompanies());
      await withJobLock("programs", () => rollupSummaries());
      await dbStats();
      break;
    case "recipient-links":
      await withJobLock("mapping", async () => {
        await applyRecipientLinks();
        await rollupSummaries();
      });
      break;
    case "reconcile":
      await withJobLock("reconcile", () => reconcile());
      break;
    case "share-counts":
      await withJobLock("edgar", () => shareCounts({ limit }));
      break;
    case "filing-excerpt":
      // Read-only: e.g. filing-excerpt QNT,ANT --forms 424B4 --terms "lock-up,Class B"
      if (!arg) throw new Error("filing-excerpt needs tickers, e.g. QNT,ANT");
      await filingExcerpt({
        tickers: arg.split(","),
        forms: values.forms ? String(values.forms).split(",") : undefined,
        terms: values.terms ? String(values.terms).split(",") : undefined, // "_" stands for a space
        window: values.window ? Number(values.window) : undefined,
      });
      break;
    case "weekly-digest":
      await withJobLock("digest", () => weeklyDigest());
      break;
    case "db-stats":
      await dbStats();
      break;
    case "explain":
      // Read-only: e.g. explain D8QQPFNYJD63,N3PBJAVNKF61
      await explain({ ueis: arg ? arg.split(",") : [] });
      break;
    default:
      console.error(`unknown job "${job}"\n\n${USAGE}`);
      process.exitCode = 2;
  }
}

const softFailures: string[] = [];

/** Run a non-critical job; record failure (exit code 1 at the end) but keep going. */
async function soft(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    softFailures.push(name);
    console.error(`[${name}] failed:`, err);
    reportJobError(err, name);
  }
}

async function matchAndRollup(full: boolean) {
  await matchTickers({ full });
  await applyRecipientLinks();
  // Admin decisions can move recipients between companies at any time; a full company
  // rollup after matching keeps every company's totals consistent.
  await rollupCompanies();
}

main()
  .then(() => {
    if (softFailures.length) {
      console.error(`Completed with failures in: ${softFailures.join(", ")}`);
      process.exitCode = 1;
    }
  })
  .catch((err) => {
    console.error(err);
    reportJobError(err, process.argv[2] ?? "ingest");
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeJobPool();
    await flushJobMonitoring();
  });
