import { dataConfig } from "@/config/data";
import { DISCLAIMER, siteConfig } from "@/config/site";
import { formatUsdCompact } from "@/lib/format";
import { escapeHtml, type EmailMessage } from "./send";

/** Plain, client-safe layout shared by all emails. */
export function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f7f8fa;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border:1px solid #e3e6eb;border-radius:8px">
<tr><td style="padding:24px">
<div style="font-weight:600;font-size:16px;margin-bottom:16px">${escapeHtml(siteConfig.name)}</div>
<h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(title)}</h1>
${bodyHtml}
<p style="font-size:12px;color:#5b6474;margin-top:24px;border-top:1px solid #e3e6eb;padding-top:12px">${escapeHtml(DISCLAIMER)}</p>
</td></tr></table></td></tr></table></body></html>`;
}

export function magicLinkEmail(to: string, url: string): EmailMessage {
  const host = new URL(url).host;
  return {
    to,
    subject: `Sign in to ${siteConfig.name}`,
    html: layout(
      "Your sign-in link",
      `<p>Click the button to sign in to ${escapeHtml(siteConfig.name)}. The link expires in 15 minutes and works once.</p>
<p style="margin:20px 0"><a href="${escapeHtml(url)}" style="background:#1f5fbf;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;display:inline-block">Sign in</a></p>
<p style="font-size:13px;color:#5b6474">If you didn't request this, you can ignore this email. Requested for ${escapeHtml(host)}.</p>`,
    ),
    text: `Sign in to ${siteConfig.name}:\n${url}\n\nThe link expires in 15 minutes. If you didn't request it, ignore this email.\n\n${DISCLAIMER}`,
  };
}

export interface AlertAward {
  ticker: string;
  companyName: string;
  recipientName: string;
  obligation: number;
  actionDate: Date;
  agencyName: string | null;
  description: string | null;
  sourceUrl: string;
}

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Digest of new awards for a user's watched companies. */
export function alertDigestEmail(to: string, awards: AlertAward[], extra: number): EmailMessage {
  const manageUrl = `${siteConfig.url}/watchlists`;
  const tickers = [...new Set(awards.map((a) => a.ticker))];
  const subject =
    awards.length === 1
      ? `${awards[0].ticker}: new ${usd(awards[0].obligation)} federal award`
      : `New federal awards for ${tickers.slice(0, 3).join(", ")}${tickers.length > 3 ? ` +${tickers.length - 3}` : ""}`;
  const rows = awards
    .map(
      (a) => `<tr><td style="padding:8px 0;border-top:1px solid #e3e6eb">
<div style="font-weight:600">${escapeHtml(a.ticker)} · ${escapeHtml(usd(a.obligation))}</div>
<div style="font-size:13px">${escapeHtml(a.description ?? "Award")}</div>
<div style="font-size:12px;color:#5b6474">${escapeHtml(a.recipientName)} · ${escapeHtml(a.agencyName ?? "")} · ${day(a.actionDate)} ·
<a href="${escapeHtml(a.sourceUrl)}">Source record</a></div></td></tr>`,
    )
    .join("");
  const more = extra > 0 ? `<p style="font-size:13px">…and ${extra} more. See them on your watchlist.</p>` : "";
  return {
    to,
    subject,
    html: layout(
      "New awards for companies you watch",
      `<table role="presentation" width="100%">${rows}</table>${more}
<p style="font-size:13px;margin-top:16px"><a href="${escapeHtml(manageUrl)}">Manage watchlists and alert thresholds</a></p>`,
    ),
    text: [
      "New awards for companies you watch:",
      ...awards.map(
        (a) => `- ${a.ticker} ${usd(a.obligation)}: ${a.description ?? "Award"} (${a.recipientName}, ${day(a.actionDate)}) ${a.sourceUrl}`,
      ),
      extra > 0 ? `...and ${extra} more.` : "",
      `Manage alerts: ${manageUrl}`,
      "",
      DISCLAIMER,
    ].join("\n"),
    headers: { "List-Unsubscribe": `<${manageUrl}>` },
  };
}

const button = (href: string, label: string) =>
  `<p style="margin:20px 0"><a href="${escapeHtml(href)}" style="background:#1f5fbf;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;display:inline-block">${escapeHtml(label)}</a></p>`;

/** Double opt-in for the free weekly email. */
export function digestConfirmEmail(to: string, token: string): EmailMessage {
  const url = `${siteConfig.url}/digest/confirm/${encodeURIComponent(token)}`;
  return {
    to,
    subject: `Confirm your ${siteConfig.name} weekly email`,
    html: layout(
      "Confirm your subscription",
      `<p>Click the button to get a free weekly email of the largest new federal contracts and grants to public companies.</p>
${button(url, "Confirm subscription")}
<p style="font-size:13px;color:#5b6474">If you didn't sign up, ignore this email and you won't hear from us.</p>`,
    ),
    text: `Confirm your free ${siteConfig.name} weekly email:\n${url}\n\nIf you didn't sign up, ignore this email.\n\n${DISCLAIMER}`,
  };
}

export interface DigestAward {
  ticker: string;
  companyName: string;
  obligation: number;
  actionDate: Date;
  agencyName: string | null;
  description: string | null;
}

/** The free weekly email: largest awards to public companies published on the free site this week. */
export function weeklyDigestEmail(to: string, token: string, awards: DigestAward[], weekLabel: string): EmailMessage {
  const unsubscribeUrl = `${siteConfig.url}/digest/unsubscribe/${encodeURIComponent(token)}`;
  const oneClick = `${siteConfig.url}/api/digest/unsubscribe?token=${encodeURIComponent(token)}`;
  const company = (t: string) => `${siteConfig.url}/company/${encodeURIComponent(t)}?utm_source=digest`;
  const rankings = `${siteConfig.url}/top-government-contractors?utm_source=digest`;
  const pricing = `${siteConfig.url}/pricing?from=digest#waitlist`;
  const top = awards[0];
  const subject = top
    ? `${top.ticker} ${usd(top.obligation)} and ${awards.length - 1} more federal awards this week`
    : `${siteConfig.name} weekly`;
  const rows = awards
    .map(
      (a) => `<tr><td style="padding:8px 0;border-top:1px solid #e3e6eb">
<div style="font-weight:600"><a href="${escapeHtml(company(a.ticker))}" style="color:#111827">${escapeHtml(a.ticker)}</a> · ${escapeHtml(a.companyName)} · ${escapeHtml(usd(a.obligation))}</div>
<div style="font-size:13px">${escapeHtml(a.description ?? "Award")}</div>
<div style="font-size:12px;color:#5b6474">${escapeHtml(a.agencyName ?? "")} · ${day(a.actionDate)}</div></td></tr>`,
    )
    .join("");
  return {
    to,
    subject,
    html: layout(
      `Largest federal awards to public companies, ${weekLabel}`,
      `<p style="font-size:13px;color:#5b6474">Contracts and grants on awards with a lifetime value of ${escapeHtml(formatUsdCompact(dataConfig.minAwardUsd))} or more, published on ${escapeHtml(siteConfig.name)}'s free site this week.</p>
<table role="presentation" width="100%">${rows}</table>
<p style="font-size:13px;margin-top:16px"><a href="${escapeHtml(rankings)}">See the top government contractors</a></p>
<p style="font-size:13px">Want these the day they're published, plus alerts for the companies you follow? <a href="${escapeHtml(pricing)}">Join the Pro waitlist</a>.</p>
<p style="font-size:12px;color:#5b6474"><a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a></p>`,
    ),
    text: [
      `Largest federal awards to public companies, ${weekLabel}:`,
      ...awards.map((a) => `- ${a.ticker} (${a.companyName}) ${usd(a.obligation)}: ${a.description ?? "Award"} — ${a.agencyName ?? ""}, ${day(a.actionDate)}`),
      "",
      `Top government contractors: ${rankings}`,
      `Unsubscribe: ${unsubscribeUrl}`,
      "",
      DISCLAIMER,
    ].join("\n"),
    headers: { "List-Unsubscribe": `<${oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
