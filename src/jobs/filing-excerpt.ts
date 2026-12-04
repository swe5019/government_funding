import { fetchSecText, fetchSubmissions, fetchTickersFile, padCik, parseTickersFile } from "@/lib/sources/edgar/client";
import { recentFilings } from "@/lib/sources/edgar/filings";
import { htmlToText } from "@/lib/sources/html";
import { consoleLogger, type Logger } from "./runner";

/**
 * Read-only research helper for hand-entered data (lock-up schedules): for each ticker, list
 * its offering filings, print the passages of its latest matching prospectus around the given
 * terms, and print its reported shares outstanding. Writes nothing.
 */
export async function filingExcerpt(opts: {
  tickers: string[];
  forms?: string[];
  terms?: string[];
  window?: number;
  maxHits?: number;
  log?: Logger;
}) {
  const log = opts.log ?? consoleLogger;
  const forms = opts.forms ?? ["424B4"];
  const terms = (opts.terms ?? ["lock-up", "lockup", "shares of our common stock outstanding", "Class A common stock outstanding"]).map((t) => t.replace(/_/g, " "));
  const window = opts.window ?? 700;
  const maxHits = opts.maxHits ?? 40;
  const companies = parseTickersFile(await fetchTickersFile());

  for (const ticker of opts.tickers) {
    const c = companies.find((x) => x.tickers.includes(ticker.toUpperCase()));
    if (!c) {
      log.info(`=== ${ticker}: not in SEC company tickers file`);
      continue;
    }
    log.info(`=== ${ticker}: ${c.name} (CIK ${c.cik})`);
    const sub = await fetchSubmissions(c.cik);
    const offering = recentFilings(sub, c.cik, ["S-1", "S-1/A", "F-1", "424B1", "424B3", "424B4", "424B5", "424B7", "S-3", "S-3ASR", "S-8", "S-4"], "2024-01-01");
    for (const f of offering.slice(0, 40)) log.info(`  filing ${f.filedAt} ${f.form} ${f.url}`);

    try {
      const concept = await (await import("@/lib/sources/edgar/xbrl")).fetchSharesOutstanding(c.cik);
      for (const p of concept.slice(-16)) log.info(`  shares ${p.asOf} ${p.shares.toLocaleString("en-US")} (${p.form} filed ${p.filedAt}, ${p.concept})`);
    } catch (err) {
      log.info(`  shares: ${err instanceof Error ? err.message : err}`);
    }

    const doc = offering.find((f) => forms.includes(f.form));
    if (!doc) {
      log.info(`  no ${forms.join("/")} filing found`);
      continue;
    }
    log.info(`  --- excerpts from ${doc.form} filed ${doc.filedAt}: ${doc.url}`);
    const text = htmlToText(await fetchSecText(doc.url)).replace(/\s+/g, " ");
    const re = new RegExp(terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi");
    let last = -Infinity;
    let hits = 0;
    for (const m of text.matchAll(re)) {
      if (m.index! < last + window) continue; // skip overlaps
      last = m.index!;
      log.info(`  [${++hits}] …${text.slice(Math.max(0, m.index! - window / 2), m.index! + window)}…`);
      if (hits >= maxHits) break;
    }
  }
}

export { padCik };
