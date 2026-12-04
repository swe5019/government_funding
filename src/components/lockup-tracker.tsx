import type { Lockup, LockupHolder } from "@/config/lockups";
import { scheduleFor, type ReleaseStatus } from "@/lib/dilution";
import { formatDate, formatShares, formatUsd, formatUsdCompact } from "@/lib/format";
import { Countdown } from "./countdown";

/**
 * Lock-up and dilution tracker for a recent IPO, laid out like a research dashboard: status
 * banner, countdown, headline tiles, ownership bar, share-structure note, the full schedule,
 * principal holders and factual notes. Every figure comes from src/config/lockups.ts, which is
 * entered from the company's final prospectus.
 */

const HOLDER_COLORS = ["#D97706", "#1D4ED8", "#6B7280", "#16A34A", "#94A3B8", "#7C3AED", "#0891B2", "#DC2626"];
const label = "text-[10px] font-bold uppercase tracking-wider text-muted";
const card = "rounded-lg border border-line bg-surface p-4";
const pctOf = (n: number, total: number) => `${((n / total) * 100).toFixed(1)}%`;

/** 9:30 AM Eastern (market open) on a date, as an ISO string with the right UTC offset. */
function marketOpenEt(date: string): string {
  const probe = new Date(`${date}T12:00:00Z`);
  const tz = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" })
    .formatToParts(probe)
    .find((p) => p.type === "timeZoneName")?.value; // e.g. "GMT-5"
  const h = Number(tz?.replace("GMT", "") || -5);
  const off = `${h < 0 ? "-" : "+"}${String(Math.abs(h)).padStart(2, "0")}:00`;
  return `${date}T09:30:00${off}`;
}

type Row = {
  key: string;
  date: string | null;
  dateLabel: string;
  title: string;
  detail: string;
  badge: { text: string; cls: string };
  shares: number | null;
  tone: "past" | "next" | "critical" | "pending" | "normal" | "struck";
};

const BADGE = {
  issuance: { text: "Issuance", cls: "bg-green-100 text-green-800" },
  option: { text: "Option", cls: "bg-blue-100 text-blue-800" },
  pending: { text: "Pending", cls: "bg-amber-100 text-amber-800" },
  info: { text: "Info", cls: "bg-blue-100 text-blue-800" },
  release: { text: "Lock-up release", cls: "bg-red-100 text-red-700" },
  conditional: { text: "Conditional", cls: "bg-amber-100 text-amber-800" },
};

export function LockupTracker({ lockup, today }: { lockup: Lockup; today: string }) {
  const total = lockup.sharesOutstandingAfterIpo;
  const ipo = lockup.sharesOffered;
  const schedule = scheduleFor(lockup, today);
  const next = schedule.find((r) => r.status === "next");
  const dated = schedule.filter((r) => r.status !== "not_triggered" && r.date).map((r) => r.date!);
  const lastDate = dated.sort().at(-1) ?? null;
  const ended = !next && schedule.every((r) => r.status === "released" || r.status === "not_triggered");
  const daysTo = (d: string) => Math.ceil((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  const biggest = schedule
    .filter((r) => r.release.shares && r.status !== "released" && r.status !== "not_triggered")
    .sort((a, b) => b.release.shares! - a.release.shares!)[0];

  const holders = lockup.holders ?? [];
  const lockedShares = holders.filter((h) => h.lockup === "locked").reduce((s, h) => s + h.shares, 0);
  const largest = [...holders].filter((h) => h.votingPctAfter).sort((a, b) => b.votingPctAfter! - a.votingPctAfter!)[0];

  const rows: Row[] = [
    ...(lockup.milestones ?? []).map<Row>((m, i) => ({
      key: `m${i}`,
      date: m.date,
      dateLabel: formatDate(m.date),
      title: m.title,
      detail: m.detail,
      badge: BADGE[m.kind],
      shares: m.shares ?? null,
      tone: m.kind === "pending" ? "pending" : m.date <= today ? "past" : "normal",
    })),
    ...schedule.map<Row>((r) => ({
      key: `r${r.index}`,
      date: r.date,
      dateLabel: r.date ? (r.dateKind === "no_later_than" ? `By ${formatDate(r.date)}` : formatDate(r.date)) : "Not set yet",
      title: r.release.trigger,
      detail: [r.release.holders, r.release.condition ? `Condition: ${r.release.condition}` : null].filter(Boolean).join(" · "),
      badge: r.release.condition ? BADGE.conditional : BADGE.release,
      shares: r.release.shares,
      tone: statusTone(r.status, r.release.shares, biggest?.index === r.index),
    })),
  ].sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
  const maxRowShares = Math.max(1, ...rows.map((r) => r.shares ?? 0));

  return (
    <div id="lockup" className="space-y-4 rounded-xl border border-line bg-bg p-3 sm:p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-surface px-4 py-3">
        <h3 className="min-w-[200px] flex-1 text-sm font-bold">
          <span className="mr-1 font-mono text-amber-700">{lockup.ticker}</span> {lockup.company} — Dilution &amp; Lock-up Tracker
        </h3>
        <span className="font-mono text-[11px] text-muted">SEC 424B4 · {formatDate(lockup.prospectusDate)}</span>
        <span
          className={`whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-bold ${ended ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700"}`}
        >
          {ended && lastDate
            ? `🔓 Lock-up ended ${formatDate(lastDate)}`
            : next
              ? `⏱ ${daysTo(next.date!)} days to next release (${formatDate(next.date)})`
              : "Releases waiting on results dates"}
        </span>
      </div>

      {/* Banner */}
      <div className={`flex gap-3 rounded-lg border px-4 py-3 ${ended ? "border-green-600 bg-green-50" : "border-red-500 bg-red-50"}`}>
        <span className="text-lg leading-none" aria-hidden>
          {ended ? "🔓" : "⚠"}
        </span>
        <div>
          <div className={`font-bold ${ended ? "text-green-800" : "text-red-700"}`}>
            {ended && lastDate
              ? `Lock-up ended ${formatDate(lastDate)}${schedule.length === 1 ? ": a single release, no staged schedule" : ""}`
              : next
                ? `Next release ${formatDate(next.date)}: up to ${next.release.shares ? formatShares(next.release.shares) : "an unstated number of"} shares${next.release.shares ? ` (${(next.release.shares / ipo).toFixed(1)}× the IPO shares)` : ""}`
                : "Next releases are tied to earnings dates not yet announced"}
          </div>
          <p className="mt-0.5 text-xs text-muted">{lockup.summary}</p>
        </div>
      </div>

      {/* Countdown */}
      <div className={card}>
        <div className={`${label} mb-3`}>
          {ended && lastDate ? `Lock-up expiry — ${formatDate(lastDate)}` : next ? `Countdown to next release — ${formatDate(next.date)}` : "Countdown"}
        </div>
        {next ? (
          <Countdown target={marketOpenEt(next.date!)} endedLabel="Released" />
        ) : ended && lastDate ? (
          <p className="text-lg font-semibold text-green-700">Ended {daysTo(lastDate) * -1} days ago ({formatDate(lastDate)})</p>
        ) : (
          <p className="text-sm text-muted">Dates are set when the company announces its results dates.</p>
        )}
        <p className="mt-2 text-xs text-muted">
          Prospectus dated {formatDate(lockup.prospectusDate)}.{next ? " Counts to 9:30 AM Eastern on the release date." : ""}{" "}
          {lockup.earlyRelease}
        </p>
      </div>

      {/* Tiles */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Tile title="Total shares after IPO" value={formatShares(total)} sub={shortNote(lockup)} />
        <Tile title="IPO shares" value={formatShares(ipo)} sub={`${pctOf(ipo, total)} of total`} tone="text-green-700" />
        {lockedShares > 0 ? (
          <Tile
            title="Locked (named holders)"
            value={formatShares(lockedShares)}
            sub={`${pctOf(lockedShares, total)} · ${(lockedShares / ipo).toFixed(1)}× IPO shares`}
            tone="text-red-600"
          />
        ) : (
          <Tile title="Largest single release" value={biggest?.release.shares ? formatShares(biggest.release.shares) : "—"} sub={biggest ? (biggest.date ? formatDate(biggest.date) : "date not set") : undefined} tone="text-red-600" />
        )}
        {largest ? (
          <Tile title={`${largest.name.replace(/ entities$/, "")} voting power`} value={`${largest.votingPctAfter}%`} sub={`${formatShares(largest.shares)} ${largest.instrument.split(" (")[0]}`} tone="text-amber-700" />
        ) : (
          <Tile title="Release steps" value={String(lockup.releases.length)} sub="per the prospectus" tone="text-amber-700" />
        )}
        <Tile title="IPO price" value={formatUsd(lockup.ipoPriceUsd)} sub={lockup.underwritersOption ? `+ option for ${formatShares(lockup.underwritersOption)} shares` : undefined} />
        <Tile title="IPO raise (gross)" value={formatUsdCompact(lockup.ipoPriceUsd * ipo)} sub="before the underwriters' option" tone="text-blue-700" />
      </div>

      {/* Ownership */}
      {holders.length > 0 && <Ownership holders={holders} total={total} />}

      {/* Structure */}
      {lockup.structure && (
        <div className={card}>
          <div className={`${label} mb-2`}>{lockup.structure.title}</div>
          <div className="max-w-3xl space-y-2 text-sm leading-relaxed text-muted">
            {lockup.structure.paragraphs.map((p) => (
              <p key={p.slice(0, 24)}>{p}</p>
            ))}
          </div>
        </div>
      )}

      {/* Schedule */}
      <div className={card}>
        <div className={`${label} mb-3`}>Complete lock-up &amp; dilution schedule — from the SEC 424B4</div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Lock-up and dilution schedule">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="border-b border-line text-left">
              <tr className={label}>
                <th className="px-2 py-1.5">Date</th>
                <th className="px-2 py-1.5">Event</th>
                <th className="px-2 py-1.5">Type</th>
                <th className="px-2 py-1.5 text-right">Shares (up to)</th>
                <th className="px-2 py-1.5 text-right">% of total</th>
                <th className="px-2 py-1.5 text-right">× IPO shares</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className={`border-b border-line align-top last:border-0 ${ROW_TONE[r.tone]}`}>
                  <td className="whitespace-nowrap px-2 py-2.5 font-mono text-xs">
                    <span className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${DOT[r.tone]}`} />
                    {r.dateLabel}
                  </td>
                  <td className="px-2 py-2.5">
                    <div className={`font-semibold ${r.tone === "struck" ? "line-through" : ""}`}>{r.title}</div>
                    <div className="text-xs leading-snug text-muted">{r.detail}</div>
                    {r.shares ? (
                      <div className="mt-1.5 h-1 overflow-hidden rounded bg-line">
                        <div className={`h-full rounded ${BAR[r.tone]}`} style={{ width: `${Math.max(2, (r.shares / maxRowShares) * 100)}%` }} />
                      </div>
                    ) : null}
                  </td>
                  <td className="px-2 py-2.5">
                    <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${r.badge.cls}`}>{r.badge.text}</span>
                    {r.tone === "struck" && <span className="mt-1 block text-[10px] text-muted">Condition not met</span>}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-xs">{r.shares ? formatShares(r.shares) : "—"}</td>
                  <td className="px-2 py-2.5 text-right font-mono text-xs">{r.shares ? pctOf(r.shares, total) : "—"}</td>
                  <td className="px-2 py-2.5 text-right font-mono text-xs">{r.shares ? `${(r.shares / ipo).toFixed(2)}×` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Holders */}
      {holders.length > 0 && (
        <div className={card}>
          <div className={`${label} mb-3`}>Principal stockholders — from the 424B4 beneficial ownership table</div>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Principal stockholders">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-line text-left">
                <tr className={label}>
                  <th className="px-2 py-1.5">Holder</th>
                  <th className="px-2 py-1.5">Instrument</th>
                  <th className="px-2 py-1.5 text-right">Shares</th>
                  <th className="px-2 py-1.5 text-right">% voting</th>
                  <th className="px-2 py-1.5">Lock-up</th>
                </tr>
              </thead>
              <tbody>
                {holders.map((h) => (
                  <tr key={h.name} className="border-b border-line align-top last:border-0">
                    <td className="px-2 py-2.5">
                      <div className="font-semibold">{h.name}</div>
                      {h.detail && <div className="text-xs text-muted">{h.detail}</div>}
                    </td>
                    <td className="px-2 py-2.5 font-mono text-xs">{h.instrument}</td>
                    <td className="px-2 py-2.5 text-right font-mono text-xs">{h.shares.toLocaleString("en-US")}</td>
                    <td className="px-2 py-2.5 text-right font-mono text-xs">{h.votingPctAfter ? `${h.votingPctAfter}%` : "—"}</td>
                    <td className="px-2 py-2.5">
                      <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${LOCK_BADGE[h.lockup](ended).cls}`}>
                        {LOCK_BADGE[h.lockup](ended).text}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Facts */}
      {lockup.facts && lockup.facts.length > 0 && (
        <div className={card}>
          <div className={`${label} mb-3`}>Key facts from the filing</div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {lockup.facts.map((f, i) => (
              <div key={f.title} className={`rounded-lg border border-line border-l-[3px] p-3 ${FACT_BORDER[i % FACT_BORDER.length]}`}>
                <div className={label}>{f.label}</div>
                <div className="mt-0.5 text-sm font-semibold">{f.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="border-t border-line pt-2 text-center text-[11px] text-muted">
        Source:{" "}
        <a href={lockup.prospectusUrl} className="text-amber-700 underline underline-offset-2" rel="noopener noreferrer" target="_blank">
          SEC 424B4 final prospectus, {formatDate(lockup.prospectusDate)}
        </a>{" "}
        · &ldquo;Up to&rdquo; amounts are the most that may be sold, not sales · Checked {formatDate(lockup.verifiedAt)} · Not investment
        advice.
      </p>
    </div>
  );
}

function shortNote(l: Lockup) {
  return l.sharesOutstandingNote.length > 60 ? "all share classes, per the prospectus" : l.sharesOutstandingNote;
}

function statusTone(s: ReleaseStatus, shares: number | null, isBiggest: boolean): Row["tone"] {
  if (s === "released") return "past";
  if (s === "not_triggered") return "struck";
  if (s === "next") return "next";
  if (isBiggest && shares) return "critical";
  return s === "pending" ? "pending" : "normal";
}

const ROW_TONE: Record<Row["tone"], string> = {
  past: "bg-gray-50 text-gray-600",
  struck: "bg-gray-50 text-gray-600",
  next: "bg-amber-50",
  critical: "bg-red-50",
  pending: "",
  normal: "",
};
const DOT: Record<Row["tone"], string> = {
  past: "bg-gray-400",
  struck: "bg-red-300",
  next: "bg-amber-500",
  critical: "bg-red-600",
  pending: "bg-blue-500",
  normal: "bg-blue-600",
};
const BAR: Record<Row["tone"], string> = {
  past: "bg-gray-400",
  struck: "bg-gray-300",
  next: "bg-amber-500",
  critical: "bg-red-600",
  pending: "bg-blue-500",
  normal: "bg-blue-600",
};
const LOCK_BADGE: Record<LockupHolder["lockup"], (ended: boolean) => { text: string; cls: string }> = {
  locked: (ended) => (ended ? { text: "Lock-up ended", cls: "bg-green-100 text-green-800" } : { text: "Locked", cls: "bg-red-100 text-red-700" }),
  free: () => ({ text: "Free since IPO", cls: "bg-green-100 text-green-800" }),
  unknown: () => ({ text: "Not itemized", cls: "bg-amber-100 text-amber-800" }),
};
const FACT_BORDER = ["border-l-red-600", "border-l-amber-500", "border-l-blue-600", "border-l-green-600"];

function Tile({ title, value, sub, tone }: { title: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3.5 py-3">
      <div className={label}>{title}</div>
      <div className={`font-mono text-lg font-semibold tabular-nums ${tone ?? ""}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

function Ownership({ holders, total }: { holders: LockupHolder[]; total: number }) {
  const free = holders.filter((h) => h.lockup === "free").reduce((s, h) => s + h.shares, 0);
  const locked = holders.filter((h) => h.lockup === "locked").reduce((s, h) => s + h.shares, 0);
  const other = Math.max(0, total - free - locked);
  return (
    <div className={card}>
      <div className={`${label} mb-3`}>Ownership after the IPO — {formatShares(total)} shares</div>
      <div className="mb-3 flex h-5 overflow-hidden rounded-md" role="img" aria-label="Ownership by holder">
        {holders.map((h, i) => (
          <div key={h.name} style={{ width: `${(h.shares / total) * 100}%`, background: HOLDER_COLORS[i % HOLDER_COLORS.length] }} />
        ))}
      </div>
      <ul className="grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
        {holders.map((h, i) => (
          <li key={h.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: HOLDER_COLORS[i % HOLDER_COLORS.length] }} />
            <span className="flex-1 text-muted">{h.name}</span>
            <span className="font-mono text-muted">{formatShares(h.shares)}</span>
            <span className="w-12 text-right font-mono text-muted">{pctOf(h.shares, total)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <div className={`${label} mb-1.5`}>Free vs. locked at the IPO</div>
        <div className="flex h-7 overflow-hidden rounded-md text-[11px] font-bold text-white [text-shadow:0_1px_2px_rgba(0,0,0,.45)]">
          <div className="flex items-center whitespace-nowrap bg-green-700 px-2" style={{ width: `${(free / total) * 100}%` }}>
            Free {pctOf(free, total)}
          </div>
          <div className="flex items-center justify-end whitespace-nowrap bg-red-700 px-2" style={{ width: `${(locked / total) * 100}%` }}>
            Locked {pctOf(locked, total)}
          </div>
          <div className="bg-gray-400" style={{ width: `${(other / total) * 100}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-muted">
          Locked = named holders the prospectus puts under the lock-up; grey = holders it doesn&rsquo;t itemize (
          {pctOf(other, total)}). Locked holdings are {(locked / Math.max(free, 1)).toFixed(1)}× the shares free at the IPO.
        </p>
      </div>
    </div>
  );
}
