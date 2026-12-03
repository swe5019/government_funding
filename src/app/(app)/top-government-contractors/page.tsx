import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LastUpdated } from "@/components/last-updated";
import { DigestSignup } from "@/components/digest-signup";
import { RankingNav, RankingTable } from "@/components/ranking-table";
import { UpgradeNotice } from "@/components/upgrade-notice";
import { dataConfig } from "@/config/data";
import { formatUsdCompact } from "@/lib/format";
import { getViewer } from "@/lib/gating/viewer";
import { getTopContractors, rankingYears } from "@/lib/rankings";

const LIMIT = 100;
const title = "Top government contractors: public companies ranked by federal contracts and awards";
const description =
  "The publicly traded companies with the most U.S. federal money obligated on large contracts and grants over the last 12 months, by stock ticker, with change vs the prior year and the top awarding agency. From official USAspending.gov records.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/top-government-contractors" },
  openGraph: { title, description, url: "/top-government-contractors" },
};

export default function TopContractorsPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Top government contractors among public companies</h1>
        <p className="max-w-3xl text-sm text-muted">
          Publicly traded companies ranked by the federal contract and grant money obligated to them over the last 12
          months, from official USAspending.gov records linked to stock tickers. Only awards with a lifetime value of{" "}
          {formatUsdCompact(dataConfig.minAwardUsd)} or more are included, and the amounts are what was obligated on
          them in the last 12 months (net of de-obligations). Large awards are funded in pieces over several years, so a
          company can show a small figure here, and companies that mostly win smaller contracts are understated.
        </p>
      </header>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-line" aria-busy="true" />}>
        <Rankings />
      </Suspense>
    </div>
  );
}

async function Rankings() {
  await connection();
  const [viewer, rows] = await Promise.all([getViewer(), getTopContractors(LIMIT)]);
  return (
    <>
      <RankingNav years={rankingYears()} current="last12" />
      <LastUpdated viewer={viewer} />
      <RankingTable
        rows={rows.map((r) => ({ ...r, amount: r.last12, change: r.growth }))}
        listName={title}
        amountLabel="Obligated last 12 months"
        changeLabel="vs prior year"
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
    </>
  );
}
