import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DigestSignup } from "@/components/digest-signup";
import { lockups } from "@/config/lockups";
import { fundedLockupTickers, upcomingReleases } from "@/lib/dilution";
import { formatDate, formatShares } from "@/lib/format";

const title = "Upcoming IPO lock-up expirations";
const description =
  "When insiders and early investors of recently listed companies can start selling: lock-up release dates and share amounts taken from each company's final IPO prospectus, with links to the SEC filing.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/ipo-lockups" },
  openGraph: { title, description, url: "/ipo-lockups" },
};

export default function IpoLockupsPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Upcoming IPO lock-up expirations</h1>
        <p className="max-w-3xl text-sm text-muted">
          For recently listed companies that receive federal contracts, grants or announced federal deals. After an IPO, insiders and early investors agree not to sell for a period, often released in steps. These dates and
          &ldquo;up to&rdquo; share amounts come from each company&rsquo;s final prospectus on SEC EDGAR; actual sales can be
          lower, and underwriters can release shares early. Releases tied to earnings show a date once the results date is
          known.
        </p>
      </header>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-md bg-line" aria-busy="true" />}>
        <Calendar />
      </Suspense>
      <DigestSignup source="lockups" />
      <p className="text-xs text-muted">Informational only. Not investment advice.</p>
    </div>
  );
}

async function Calendar() {
  await connection();
  const funded = await fundedLockupTickers();
  const rows = upcomingReleases(new Date().toISOString().slice(0, 10), funded);
  return (
    <>
      <div className="overflow-x-auto rounded-md border border-line bg-surface" tabIndex={0} role="region" aria-label="Upcoming lock-up releases">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Company</th>
              <th className="px-3 py-2 font-medium">When (per prospectus)</th>
              <th className="px-3 py-2 text-right font-medium">Up to shares</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.lockup.ticker}-${r.index}`} className="border-b border-line align-top last:border-0">
                <td className="whitespace-nowrap px-3 py-2">
                  {r.date ? (r.dateKind === "no_later_than" ? `By ${formatDate(r.date)}` : formatDate(r.date)) : "Not set yet"}
                </td>
                <td className="px-3 py-2">
                  <Link href={`/company/${encodeURIComponent(r.lockup.ticker)}#lockup`} className="hover:underline">
                    <span className="font-mono font-medium">{r.lockup.ticker}</span> {r.lockup.company}
                  </Link>
                </td>
                <td className="px-3 py-2">
                  <div>{r.release.trigger}</div>
                  <div className="text-xs text-muted">{r.release.holders}</div>
                </td>
                <td className="tabular px-3 py-2 text-right">{r.release.shares ? formatShares(r.release.shares) : "—"}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={4} className="px-3 py-4 text-muted">
                  No upcoming releases for the companies tracked.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        Companies tracked: {lockups.filter((l) => funded.has(l.ticker)).map((l) => l.ticker).join(", ") || "none yet"}. Only
        companies that receive federal money are listed. Prospectus links are on each company page.
      </p>
    </>
  );
}
