import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { confirmDigest } from "@/lib/digest";

export const metadata: Metadata = { title: "Confirm your weekly email", robots: { index: false } };

export default function ConfirmPage({ params }: PageProps<"/digest/confirm/[token]">) {
  return (
    <div className="mx-auto max-w-xl space-y-4 py-10 text-center">
      <Suspense fallback={<p className="text-muted">Confirming…</p>}>
        <Confirm params={params} />
      </Suspense>
      <p className="text-xs text-muted">Informational only. Not investment advice.</p>
    </div>
  );
}

async function Confirm({ params }: { params: PageProps<"/digest/confirm/[token]">["params"] }) {
  const email = await confirmDigest(decodeURIComponent((await params).token));
  if (!email) {
    return (
      <>
        <h1 className="text-2xl font-semibold">That link isn&rsquo;t valid</h1>
        <p className="text-muted">
          It may be from an older email. <Link href="/digest" className="text-accent underline">Sign up again</Link>.
        </p>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-semibold">You&rsquo;re subscribed</h1>
      <p className="text-muted">The weekly email goes out every Monday. Meanwhile, here&rsquo;s who&rsquo;s getting the most federal money:</p>
      <p>
        <Link href="/top-government-contractors" className="text-accent underline underline-offset-2">
          Top government contractors →
        </Link>
      </p>
    </>
  );
}
