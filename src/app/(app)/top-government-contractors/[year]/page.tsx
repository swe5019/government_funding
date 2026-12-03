import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LastUpdated } from "@/components/last-updated";
import { DigestSignup } from "@/components/digest-signup";
import { RankingNav, RankingTable } from "@/components/ranking-table";
import { UpgradeNotice } from "@/components/upgrade-notice";
import { dataConfig } from "@/config/data";
import { formatUsdCompact } from "@/lib/format";
import { getViewer } from "@/lib/gating/viewer";
import { getTopContractorsForYear, rankingYears } from "@/lib/rankings";

const LIMIT = 100;

/** The year in the URL, if it has a ranking page. */
function parseYear(raw: string): number | null {
  if (!/^\d{4}$/.test(raw)) return null;
  const y = Number(raw);
  return rankingYears().includes(y) ? y : null;
}

const isCurrent = (y: number) => y === new Date().getUTCFullYear();

export async function generateMetadata({ params }: PageProps<"/top-government-contractors/[year]">): Promise<Metadata> {
  const { year } = await params;
  await connection(); // the valid years depend on today's date
  const y = parseYear(year);
  if (!y) return { title: "Top government contractors" };
  const title = `Top government contractors ${y}${isCurrent(y) ? " (year to date)" : ""}: public companies ranked`;
  const description = `The publicly traded companies with the most U.S. federal contract and grant money obligated in ${y}${isCurrent(y) ? " so far" : ""}, by stock ticker, with the top awarding agency. Large awards ($100M+ lifetime value) from official USAspending.gov records.`;
  const url = `/top-government-contractors/${y}`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url } };
}

export default function YearRankingPage({ params }: PageProps<"/top-government-contractors/[year]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-line" aria-busy="true" />}>
      <YearRanking params={params} />
    </Suspense>
  );
}

async function YearRanking({ params }: { params: PageProps<"/top-government-contractors/[year]">["params"] }) {
  const { year } = await params;
  await connection();
  const y = parseYear(year);
  if (!y) notFound();
  const [viewer, rows] = await Promise.all([getViewer(), getTopContractorsForYear(y, LIMIT)]);
  const ytd = isCurrent(y);
  const heading = `Top government contractors of ${y}${ytd ? " (year to date)" : ""}`;
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{heading}</h1>
        <p className="max-w-3xl text-sm text-muted">
          Publicly traded companies ranked by the federal contract and grant money obligated to them in calendar year {y}
          {ytd ? " so far" : ""}, from official USAspending.gov records linked to stock tickers. Only awards with a lifetime
          value of {formatUsdCompact(dataConfig.minAwardUsd)} or more are included, so companies that mostly win smaller
          contracts are understated. Amounts are net of de-obligations.
        </p>
      </header>
      <RankingNav years={rankingYears()} current={y} />
      <LastUpdated viewer={viewer} />
      <RankingTable
        rows={rows.map((r) => ({ ...r, amount: r.total }))}
        listName={heading}
        amountLabel={`Obligated in ${y}${ytd ? " (YTD)" : ""}`}
      />
      <DigestSignup source="rankings" />
      {!viewer.entitlements.screener && (
        <UpgradeNotice title="Filter, sort and get alerts" source="rankings">
          Pro adds a screener (award growth, award size vs market cap, agency, sector), daily data instead of a 7-day
          delay, and email alerts when a company you follow wins a new award.
        </UpgradeNotice>
      )}
      <p className="text-xs text-muted">
        Browse by sector on the <Link href="/programs" className="underline">programs and sectors</Link> page.
      </p>
    </div>
  );
}
