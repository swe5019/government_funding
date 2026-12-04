/**
 * Recipient -> public company links entered by hand when automatic matching misses them
 * (typically subsidiaries or recipients registered under an unusual name). Each entry is checked
 * against the recipient's USAspending profile and the company's SEC filings before it's added,
 * and is applied as a reviewed match (method MANUAL, status CORRECTED) by `pnpm ingest
 * recipient-links`, which also runs after every ticker-matching run. Find candidates in the
 * "unlinked recipients" list printed by the reconcile job or on /admin/data-quality.
 */
export interface RecipientLink {
  /** The recipient's Unique Entity ID on USAspending. */
  uei: string;
  /** Recipient name as USAspending shows it (for review; the UEI is what's matched). */
  recipientName: string;
  /** Primary ticker of the public company it belongs to. */
  ticker: string;
  /** Why: e.g. "Subsidiary listed in Exhibit 21 of the 2025 10-K". */
  reason: string;
  /** Date the link was checked (YYYY-MM-DD). */
  verifiedAt: string;
}

export const recipientLinks: RecipientLink[] = [];
