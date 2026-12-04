import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { dataConfig } from "@/config/data";
import { sectors } from "@/config/sectors";
import { getLatestReconcile } from "@/lib/data-quality";
import { formatDate, formatUsdCompact } from "@/lib/format";

const title = "Methodology and coverage";
const description =
  "Where Alloqent's federal award data comes from, what is and isn't included, how award recipients are matched to stock tickers, how sectors are assigned, and how the numbers are checked against USAspending.";

export const metadata: Metadata = { title, description, alternates: { canonical: "/methodology" }, openGraph: { title, description, url: "/methodology" } };

const h2 = "text-lg font-semibold";

export default function MethodologyPage() {
  const cutoff = formatUsdCompact(dataConfig.minAwardUsd);
  return (
    <article className="mx-auto max-w-3xl space-y-8 text-sm leading-relaxed">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Methodology and coverage</h1>
        <p className="text-muted">What the numbers on this site include, what they leave out, and how we check them.</p>
      </header>

      <Suspense fallback={<div className="h-20 animate-pulse rounded-md bg-line" />}>
        <LatestCheck />
      </Suspense>

      <section className="space-y-2" id="sources">
        <h2 className={h2}>Sources</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Contracts and grants:</strong>{" "}
            <a href="https://www.usaspending.gov" className="underline">USAspending.gov</a>, the U.S. Treasury&rsquo;s official
            database of federal spending, loaded daily. Every award links to its USAspending record.
          </li>
          <li>
            <strong>Companies, tickers, share counts and offering filings:</strong>{" "}
            <a href="https://www.sec.gov/edgar" className="underline">SEC EDGAR</a>.
          </li>
          <li>
            <strong>Announced deals that aren&rsquo;t in award data yet</strong> (letters of intent, contract ceilings): official
            press releases and filings, entered by hand with a link to each source.
          </li>
          <li>
            <strong>Other context:</strong> the Federal Register, Defense Department contract announcements, and SAM.gov award
            notices.
          </li>
        </ul>
      </section>

      <section className="space-y-2" id="coverage">
        <h2 className={h2}>What&rsquo;s included, and what isn&rsquo;t</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Only awards with a lifetime value of {cutoff} or more.</strong> Smaller contracts and grants are not stored,
            so companies that mostly win smaller awards are understated. Large awards are funded in pieces over several years, so
            the amount in a given period can be much smaller than {cutoff}.
          </li>
          <li>
            <strong>History from November 2024.</strong> The free view shows the last 2 years with a 7-day delay.
          </li>
          <li>
            <strong>Prime awards only.</strong> Subcontracts and subgrants (money a prime passes to other companies) are not
            included.
          </li>
          <li>
            <strong>Not in USAspending, so not in our totals:</strong> classified work, and many &ldquo;other transaction&rdquo;
            (OT) agreements used for prototypes, including several large AI and space deals. Where such a deal was announced, it
            appears under &ldquo;Announced deals&rdquo; and is kept out of the totals.
          </li>
          <li>
            <strong>Amounts are obligations</strong> (money committed), net of de-obligations, by the date of each action. They
            are not payments, and a contract&rsquo;s ceiling or potential value is not counted.
          </li>
        </ul>
      </section>

      <section className="space-y-2" id="matching">
        <h2 className={h2}>How recipients are matched to stock tickers</h2>
        <p>
          USAspending identifies recipients by their government ID (UEI) and name, not by stock ticker. We match recipients to
          SEC-registered companies using current and former company names, subsidiaries listed in annual reports (10-K Exhibit
          21) and parent companies from SAM.gov. High-confidence matches are applied automatically; the rest are reviewed by
          hand. Company totals count only confirmed matches; possible matches are shown separately.
        </p>
      </section>

      <section className="space-y-2" id="sectors">
        <h2 className={h2}>How sectors are assigned</h2>
        <p>
          Every award belongs to exactly one industry sector, so sector totals add up to the total in the data. Contracts are
          classified by the NAICS industry code the government puts on the award; grants and other assistance, which have no
          NAICS code, by awarding agency where its purpose is clear (for example HHS grants under Health care). Awards that
          fit neither go to Unclassified. The first matching sector in this order wins:
        </p>
        <ol className="list-decimal space-y-0.5 pl-5">
          {sectors.map((s) => (
            <li key={s.slug}>
              <Link href={`/program/${s.slug}`} className="underline">
                {s.name}
              </Link>
              {s.rules.naicsPrefixes?.length ? <span className="text-muted"> · NAICS {s.rules.naicsPrefixes.join(", ")}</span> : null}
            </li>
          ))}
        </ol>
        <p>
          Investing themes (AI, space, quantum, drones and others) are separate: they match awards by agency, industry codes and
          keywords, an award can be in several, and each theme page explains its rules.
        </p>
      </section>

      <section className="space-y-2" id="checks">
        <h2 className={h2}>How the numbers are checked</h2>
        <p>
          Every week, a sample of awards (all of the largest plus a random selection) is re-read from USAspending and compared
          on amount, recipient, agency and industry code; stale amounts are corrected. Each of the largest companies&rsquo;
          totals is also recomputed from the underlying transactions to catch calculation errors.
        </p>
      </section>

      <p className="text-xs text-muted">Informational only. Not investment advice.</p>
    </article>
  );
}

async function LatestCheck() {
  await connection();
  const r = await getLatestReconcile();
  if (!r) return null;
  const pct = (v: unknown) => `${(Number(v) * 100).toFixed(0)}%`;
  return (
    <p className="rounded-md border border-line bg-surface p-3">
      <strong>Latest check ({formatDate(r.finishedAt)}):</strong> {r.awardsChecked} awards compared with USAspending,{" "}
      {r.awardMismatches === 0 ? "no differences" : `${r.awardMismatches} with differences (corrected where stale)`};{" "}
      {r.companiesChecked} company totals recomputed from transactions,{" "}
      {r.companyMismatches === 0 ? "all matched" : `${r.companyMismatches} differed`}.
      {r.publicShare !== null && <> {pct(r.publicShare)} of award money in the data goes to recipients linked to public companies.</>}
    </p>
  );
}
