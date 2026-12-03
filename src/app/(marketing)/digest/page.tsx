import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DigestSignup } from "@/components/digest-signup";
import { dataConfig } from "@/config/data";
import { formatUsdCompact } from "@/lib/format";

const title = "Free weekly email: new federal contracts to public companies";
const description =
  "Every Monday, the largest new U.S. federal contracts and grants that went to publicly traded companies, by stock ticker, from official USAspending.gov records. Free.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/digest" },
  openGraph: { title, description, url: "/digest" },
};

const STATUS: Record<string, { tone: "ok" | "warn"; text: string }> = {
  sent: { tone: "ok", text: "Check your inbox: we sent a link to confirm your subscription. (Look in spam if it isn't there in a minute.)" },
  already: { tone: "ok", text: "You're already subscribed. The next email goes out on Monday." },
  invalid: { tone: "warn", text: "That email address doesn't look right. Please try again." },
  error: { tone: "warn", text: "Something went wrong sending the confirmation email. Please try again in a few minutes." },
  unsubscribed: { tone: "ok", text: "You're unsubscribed and won't get the weekly email anymore." },
  badlink: { tone: "warn", text: "That link isn't valid anymore." },
};

export default function DigestPage({ searchParams }: PageProps<"/digest">) {
  return (
    <div className="mx-auto max-w-2xl space-y-6 py-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">The biggest federal awards to public companies, every Monday</h1>
        <p className="text-muted">
          A short free email with the largest new contracts and grants that went to publicly traded companies that week:
          the ticker, the amount, the agency and what it&rsquo;s for, with a link to each company&rsquo;s full federal award
          history.
        </p>
      </header>
      <Suspense fallback={null}>
        <Status searchParams={searchParams} />
      </Suspense>
      <DigestSignup source="digest" title="Get the weekly email" />
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
        <li>From official USAspending.gov records, matched to stock tickers.</li>
        <li>Covers awards with a lifetime value of {formatUsdCompact(dataConfig.minAwardUsd)} or more.</li>
        <li>One email a week. Unsubscribe with one click.</li>
      </ul>
      <p className="text-sm">
        Can&rsquo;t wait for Monday? See the{" "}
        <Link href="/top-government-contractors" className="text-accent underline underline-offset-2">
          top government contractors
        </Link>{" "}
        now.
      </p>
      <p className="text-xs text-muted">Informational only. Not investment advice.</p>
    </div>
  );
}

async function Status({ searchParams }: { searchParams: PageProps<"/digest">["searchParams"] }) {
  const raw = (await searchParams).status;
  const s = STATUS[Array.isArray(raw) ? raw[0] : (raw ?? "")];
  if (!s) return null;
  return (
    <p role="status" className={`rounded-md px-3 py-2 text-sm ${s.tone === "ok" ? "bg-accent/10" : "bg-warn-bg text-warn-fg"}`}>
      {s.text}
    </p>
  );
}
