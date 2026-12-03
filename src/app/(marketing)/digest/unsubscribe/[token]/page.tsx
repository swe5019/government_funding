import type { Metadata } from "next";
import { Suspense } from "react";
import { unsubscribeDigestAction } from "../../actions";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

/** A button rather than unsubscribing on page load, so link scanners in mail clients can't unsubscribe people. */
export default function UnsubscribePage({ params }: PageProps<"/digest/unsubscribe/[token]">) {
  return (
    <div className="mx-auto max-w-xl space-y-4 py-10 text-center">
      <h1 className="text-2xl font-semibold">Unsubscribe from the weekly email?</h1>
      <Suspense fallback={null}>
        <UnsubscribeForm params={params} />
      </Suspense>
      <p className="text-xs text-muted">Informational only. Not investment advice.</p>
    </div>
  );
}

async function UnsubscribeForm({ params }: { params: PageProps<"/digest/unsubscribe/[token]">["params"] }) {
  const token = decodeURIComponent((await params).token);
  return (
    <form action={unsubscribeDigestAction}>
      <input type="hidden" name="token" value={token} />
      <button type="submit" className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:opacity-90">
        Unsubscribe
      </button>
    </form>
  );
}
