import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { siteConfig } from "@/config/site";
import { displayCompanyName, formatUsdCompact } from "@/lib/format";

export interface RankingRow {
  cik: string;
  ticker: string;
  name: string;
  sector: string | null;
  amount: number;
  /** Fraction vs the comparison period (0.25 = +25%); omit the column by leaving changeLabel unset. */
  change?: number | null;
  topAgency: string | null;
}

const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(0)}%`;

/** Ranked companies with ItemList structured data, shared by the rankings pages. */
export function RankingTable({
  rows,
  listName,
  amountLabel,
  changeLabel,
}: {
  rows: RankingRow[];
  listName: string;
  amountLabel: string;
  changeLabel?: string;
}) {
  if (rows.length === 0) return <p className="text-sm text-muted">No award data loaded for this period yet.</p>;
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: listName,
          itemListOrder: "https://schema.org/ItemListOrderDescending",
          numberOfItems: rows.length,
          itemListElement: rows.map((r, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: `${displayCompanyName(r.name)} (${r.ticker})`,
            url: `${siteConfig.url}/company/${encodeURIComponent(r.ticker)}`,
          })),
        }}
      />
      <div className="overflow-x-auto rounded-md border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Company</th>
              <th className="px-3 py-2 text-right font-medium">{amountLabel}</th>
              {changeLabel && <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">{changeLabel}</th>}
              <th className="hidden px-3 py-2 font-medium md:table-cell">Top agency</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.cik} className="border-b border-line last:border-0">
                <td className="px-3 py-2 text-muted">{i + 1}</td>
                <td className="px-3 py-2">
                  <Link href={`/company/${encodeURIComponent(r.ticker)}`} className="hover:underline">
                    <span className="font-mono font-medium">{r.ticker}</span> <span>{displayCompanyName(r.name)}</span>
                  </Link>
                  {r.sector && <div className="text-xs text-muted">{r.sector}</div>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatUsdCompact(r.amount)}</td>
                {changeLabel && <td className="hidden px-3 py-2 text-right tabular-nums sm:table-cell">{pct(r.change)}</td>}
                <td className="hidden px-3 py-2 md:table-cell">{r.topAgency ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Links between the rolling and yearly rankings. */
export function RankingNav({ years, current }: { years: number[]; current: number | "last12" }) {
  const item = (href: string, label: string, active: boolean) =>
    active ? (
      <span key={href} className="font-medium text-fg">
        {label}
      </span>
    ) : (
      <Link key={href} href={href} className="text-accent hover:underline">
        {label}
      </Link>
    );
  return (
    <nav aria-label="Ranking period" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {item("/top-government-contractors", "Last 12 months", current === "last12")}
      {[...years].reverse().map((y) => item(`/top-government-contractors/${y}`, String(y), current === y))}
    </nav>
  );
}
