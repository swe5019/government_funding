import type { Lockup } from "@/config/lockups";
import {
  dilutionFormLabel,
  getDilutionFilings,
  getShareHistory,
  hasGovernmentFunding,
  scheduleFor,
  shareChange,
  type ReleaseStatus,
  type SharePointRow,
} from "@/lib/dilution";
import { formatDate, formatShares, formatUsd } from "@/lib/format";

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

      {lockup && <LockupSchedule lockup={lockup} ticker={ticker} />}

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

const STATUS_LABEL: Record<ReleaseStatus, string> = {
  released: "Released",
  next: "Next",
  upcoming: "Upcoming",
  pending: "Waiting on results date",
  not_triggered: "Condition not met",
};
const STATUS_CLASS: Record<ReleaseStatus, string> = {
  released: "bg-line text-muted",
  next: "bg-warn-bg text-warn-fg",
  upcoming: "bg-accent/10 text-accent",
  pending: "bg-accent/10 text-accent",
  not_triggered: "bg-line text-muted line-through",
};

function LockupSchedule({ lockup, ticker }: { lockup: Lockup; ticker: string }) {
  const rows = scheduleFor(lockup, today());
  const next = rows.find((r) => r.status === "next");
  return (
    <div className={card} id="lockup">
      <h3 className="text-sm font-medium">IPO lock-up schedule</h3>
      <p className="mt-1 text-sm text-muted">
        {ticker}&rsquo;s IPO priced on {formatDate(lockup.prospectusDate)} at {formatUsd(lockup.ipoPriceUsd)} a share for{" "}
        {formatShares(lockup.sharesOffered)} shares
        {lockup.underwritersOption ? ` (plus an underwriters' option for ${formatShares(lockup.underwritersOption)} more)` : ""}.{" "}
        {formatShares(lockup.sharesOutstandingAfterIpo)} shares were outstanding after the IPO ({lockup.sharesOutstandingNote}).{" "}
        {lockup.summary}
      </p>
      {next && (
        <p className="mt-2 text-sm">
          <strong>Next release:</strong> {formatDate(next.date)} ·{" "}
          {next.release.shares ? `up to ${formatShares(next.release.shares)} shares` : "number not stated"} · {next.release.holders}
        </p>
      )}
      <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Lock-up release schedule">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="py-1.5 pr-3 font-medium">Date</th>
              <th className="py-1.5 pr-3 font-medium">When (per prospectus)</th>
              <th className="py-1.5 pr-3 text-right font-medium">Up to shares</th>
              <th className="py-1.5 pr-3 text-right font-medium">% of shares after IPO</th>
              <th className="py-1.5 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.index} className="border-b border-line align-top last:border-0">
                <td className="whitespace-nowrap py-2 pr-3">
                  {r.date ? (r.dateKind === "no_later_than" ? `By ${formatDate(r.date)}` : formatDate(r.date)) : "Not set yet"}
                  {r.dateKind === "actual" && r.release.actualDateSource && (
                    <a
                      href={r.release.actualDateSource.url}
                      className="block text-xs text-accent underline underline-offset-2"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {r.release.actualDateSource.label}
                    </a>
                  )}
                </td>
                <td className="py-2 pr-3">
                  <div>{r.release.trigger}</div>
                  <div className="text-xs text-muted">{r.release.holders}</div>
                  {r.release.condition && <div className="text-xs text-muted">Condition: {r.release.condition}</div>}
                </td>
                <td className="tabular py-2 pr-3 text-right">{r.release.shares ? formatShares(r.release.shares) : "—"}</td>
                <td className="tabular py-2 pr-3 text-right">
                  {r.release.shares ? `${((r.release.shares / lockup.sharesOutstandingAfterIpo) * 100).toFixed(1)}%` : "—"}
                </td>
                <td className="py-2">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_CLASS[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        &ldquo;Up to&rdquo; amounts are the most that may be sold, not sales. {lockup.earlyRelease} Source:{" "}
        <a href={lockup.prospectusUrl} className="underline" rel="noopener noreferrer" target="_blank">
          final prospectus (SEC Form 424B4)
        </a>
        , checked {formatDate(lockup.verifiedAt)}.
      </p>
    </div>
  );
}
