import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/admin/require-admin";
import { listUnmatched } from "@/lib/admin/matches";
import { getDataQuality } from "@/lib/data-quality";
import { formatDateTime, formatUsdCompact } from "@/lib/format";

export default function DataQualityPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-md bg-line" aria-busy="true" />}>
      <DataQuality />
    </Suspense>
  );
}

const pct = (v: unknown) => (v === null || v === undefined ? "—" : `${(Number(v) * 100).toFixed(1)}%`);
const h2 = "font-semibold";
const card = "space-y-3 rounded-md border border-line bg-surface p-4";

async function DataQuality() {
  await requireAdmin();
  const [{ runs, latest, problems }, unmatched] = await Promise.all([getDataQuality(), listUnmatched("", 15)]);
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Data quality</h1>
      {!latest ? (
        <p className="text-sm text-muted">
          No checks have run yet. Run the Ingest workflow with job <code>reconcile</code> (it also runs every Sunday).
        </p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Latest check">
            {(
              [
                ["Last check", formatDateTime(latest.finishedAt!)],
                ["Awards vs USAspending", `${latest.awardsChecked - latest.awardMismatches} / ${latest.awardsChecked} match`],
                ["Company totals", `${latest.companiesChecked - latest.companyMismatches} / ${latest.companiesChecked} match`],
                ["Linked to public companies", pct(latest.publicShare)],
                ["Unclassified sector", pct(latest.unclassifiedShare)],
                ["Problems recorded", String(problems.length)],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-md border border-line bg-surface p-3">
                <div className="text-xs text-muted">{label}</div>
                <div className="tabular text-lg font-semibold">{value}</div>
              </div>
            ))}
          </section>

          <section className={card} aria-labelledby="problems">
            <h2 id="problems" className={h2}>
              Problems in the latest check
            </h2>
            {problems.length === 0 ? (
              <p className="text-sm text-muted">None. Every sampled award matched USAspending and every company total matched its transactions.</p>
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Problems">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-left text-xs uppercase text-muted">
                    <tr>
                      <th className="py-1 pr-3">Kind</th>
                      <th className="py-1 pr-3">Item</th>
                      <th className="py-1 pr-3">Field</th>
                      <th className="py-1 pr-3">Ours</th>
                      <th className="py-1 pr-3">USAspending / recomputed</th>
                      <th className="py-1">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {problems.map((p) => (
                      <tr key={p.id}>
                        <td className="py-1 pr-3">{p.kind}</td>
                        <td className="py-1 pr-3 font-mono text-xs">
                          {p.kind === "award" ? (
                            <a href={`https://www.usaspending.gov/award/${encodeURIComponent(p.item)}`} className="underline" target="_blank" rel="noopener noreferrer">
                              {p.item}
                            </a>
                          ) : (
                            <Link href={`/company/${encodeURIComponent(p.item)}`} className="underline">
                              {p.item}
                            </Link>
                          )}
                        </td>
                        <td className="py-1 pr-3">{p.field}</td>
                        <td className="py-1 pr-3 font-mono text-xs">{p.ours ?? "—"}</td>
                        <td className="py-1 pr-3 font-mono text-xs">{p.theirs ?? "—"}</td>
                        <td className="py-1">{p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-muted">&ldquo;Fixed&rdquo; means a stale award total was corrected from USAspending during the check.</p>
          </section>

          <section className={card} aria-labelledby="history">
            <h2 id="history" className={h2}>
              History
            </h2>
            <ul className="divide-y divide-line text-sm">
              {runs.map((r) => (
                <li key={r.id} className="flex flex-wrap justify-between gap-2 py-1">
                  <span>{formatDateTime(r.finishedAt!)}</span>
                  <span className="text-muted">
                    awards {r.awardsChecked - r.awardMismatches}/{r.awardsChecked} · companies {r.companiesChecked - r.companyMismatches}/
                    {r.companiesChecked} · public {pct(r.publicShare)} · unclassified {pct(r.unclassifiedShare)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <section className={card} aria-labelledby="unmatched">
        <h2 id="unmatched" className={h2}>
          Largest recipients with no company link
        </h2>
        <p className="text-xs text-muted">
          Business recipients with award money but no ticker match at all. If one belongs to a public company (often a
          subsidiary), link it on the{" "}
          <Link href="/admin/matches?tab=unmatched" className="underline">
            Unmatched
          </Link>{" "}
          tab.
        </p>
        <ul className="divide-y divide-line text-sm">
          {unmatched.map((u) => (
            <li key={u.id} className="flex flex-wrap justify-between gap-2 py-1">
              <Link href={`/admin/matches?tab=unmatched&q=${encodeURIComponent(u.name)}`} className="hover:underline">
                {u.name}
                {u.parentName && <span className="text-muted"> · parent {u.parentName}</span>}
              </Link>
              <span className="tabular">{formatUsdCompact(u.total)}</span>
            </li>
          ))}
          {!unmatched.length && <li className="py-1 text-muted">None.</li>}
        </ul>
      </section>
    </div>
  );
}
