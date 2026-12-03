import Link from "next/link";
import { subscribeDigestAction } from "@/app/(marketing)/digest/actions";

/**
 * Free weekly email sign-up. `source` records where people signed up (lowercase letters,
 * digits, ":", "_" and "-"), e.g. "home" or "company:lmt".
 */
export function DigestSignup({
  source,
  title = "Free weekly email: the biggest new federal awards to public companies",
  children,
}: {
  source: string;
  title?: string;
  children?: React.ReactNode;
}) {
  const id = `digest-email-${source.replace(/[^a-z0-9]/gi, "-")}`;
  return (
    <section className="rounded-md border border-accent/40 bg-accent/5 p-4 text-sm" aria-label="Free weekly email">
      <h2 className="font-medium">{title}</h2>
      <p className="mt-1 text-muted">
        {children ?? "Every Monday: the largest contracts and grants that reached public companies that week, with links to each company. Free; unsubscribe anytime."}
      </p>
      <form action={subscribeDigestAction} className="mt-3 flex flex-wrap gap-2">
        <input type="hidden" name="source" value={source} />
        <div className="hidden" aria-hidden="true">
          <label>
            Website <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <label htmlFor={id} className="sr-only">
          Email address
        </label>
        <input
          id={id}
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          className="min-w-0 flex-1 rounded-md border border-line bg-surface px-3 py-2"
        />
        <button type="submit" className="rounded-md bg-accent px-4 py-2 font-medium text-white hover:opacity-90">
          Get the weekly email
        </button>
      </form>
      <p className="mt-2 text-xs text-muted">
        We&rsquo;ll send one email to confirm. See the <Link href="/privacy" className="underline">privacy policy</Link>.
      </p>
    </section>
  );
}
