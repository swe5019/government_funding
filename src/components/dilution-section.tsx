import type { Lockup } from "@/config/lockups";
import {
  dilutionFormLabel,
  getDilutionFilings,
  getShareHistory,
  hasGovernmentFunding,
  shareChange,
  type SharePointRow,
} from "@/lib/dilution";
import { formatDate, formatShares } from "@/lib/format";
import { LockupTracker } from "./lockup-tracker";

const h2 = "text-sm font-semibold uppercase tracking-wide text-muted";
const card = "rounded-md border border-line bg-surface p-4";
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(0)}%`;
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Shares outstanding history (SEC XBRL), offering-related filings (SEC EDGAR) and, for recent
 * IPOs in src/config/lockups.ts, the lock-up release schedule from the prospectus. Facts and
 * links to filings only.
 */
export async function DilutionSection({ cik, ticker, lockup }: { cik: string; ticker: string; lockup: Lockup | null }) {
  // Only companies that get federal money (award data or an announced federal deal).
  if (!(await hasGovernmentFunding(cik))) return null;
  const [history, filings] = await Promise.all([getShareHistory(cik), getDilutionFilings(cik)]);
  if (!history.length && !filings.length && !lockup) return null;
  const y1 = shareChange(history, 1);
  const y2 = shareChange(history, 2);
  const latest = history.at(-1);

  return (
    <section className="space-y-4" aria-labelledby="dilution-heading">
      <h2 id="dilution-heading" className={h2}>
        Shares outstanding and dilution
      </h2>

      {latest && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Tile label="Shares outstanding" value={formatShares(latest.shares)} sub={`as of ${formatDate(latest.asOf)} (${latest.form})`} />
          {y1 && <Tile label="Change, 1 year" value={pct(y1.change)} sub={`from ${formatShares(y1.from.shares)} on ${formatDate(y1.from.asOf)}`} />}
          {y2 && <Tile label="Change, 2 years" value={pct(y2.change)} sub={`from ${formatShares(y2.from.shares)} on ${formatDate(y2.from.asOf)}`} />}
        </div>
      )}

      {lockup && <LockupTracker lockup={lockup} today={today()} />}

      {history.length > 1 && <ShareChart history={history} />}

      {filings.length > 0 && (
        <div className={card}>
          <h3 className="mb-2 text-sm font-medium">Offering and registration filings, last 2 years</h3>
          <ul className="divide-y divide-line text-sm">
            {filings.map((f) => (
              <li key={f.accession} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-1.5">
                <span>
                  <span className="font-mono text-xs">{f.form}</span> · {dilutionFormLabel(f.form)}
                </span>
                <span className="text-muted">
                  {formatDate(f.filedAt)} ·{" "}
                  <a href={f.url} className="text-accent underline underline-offset-2" rel="noopener noreferrer" target="_blank">
                    SEC filing
                  </a>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">
            A registration or prospectus doesn&rsquo;t mean shares were sold; it registers shares that can be. Open the filing
            for the amounts.
          </p>
        </div>
      )}

      <p className="text-xs text-muted">
        Share counts as {ticker} reported them to the SEC (cover-page or balance-sheet figure). Companies with several share
        classes may report only some classes.
      </p>
    </section>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className={card}>
      <div className="text-xs text-muted">{label}</div>
      <div className="tabular text-xl font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

/** Plain bar chart of reported share counts (no client JS). */
function ShareChart({ history }: { history: SharePointRow[] }) {
  const points = history.slice(-16);
  const max = Math.max(...points.map((p) => p.shares));
  return (
    <figure className={card}>
      <figcaption className="mb-3 text-sm font-medium">Reported shares outstanding</figcaption>
      <div className="flex h-36 items-end gap-1" role="img" aria-label="Bar chart of reported shares outstanding over time">
        {points.map((p) => (
          <div key={p.asOf.toISOString()} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="hidden text-[10px] text-muted sm:block">{formatShares(p.shares)}</span>
            <div className="w-full rounded-t bg-accent/70" style={{ height: `${Math.max(2, (p.shares / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>{formatDate(points[0].asOf)}</span>
        <span>{formatDate(points.at(-1)!.asOf)}</span>
      </div>
    </figure>
  );
}
