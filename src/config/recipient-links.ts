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

export const recipientLinks: RecipientLink[] = [
  {
    uei: "XMUZGJN98231",
    recipientName: "OPTUM PUBLIC SECTOR SOLUTIONS, INC.",
    ticker: "UNH",
    reason: "UnitedHealth Group (Optum) unit; VA names it part of UnitedHealth Group in the Community Care Network award",
    verifiedAt: "2026-12-04",
  },
  {
    uei: "ZE6ZM6NKSV43",
    recipientName: "HUMANA GOVERNMENT BUSINESS INC",
    ticker: "HUM",
    reason: "Humana Inc. subsidiary (Humana Military) holding the TRICARE East managed care contracts",
    verifiedAt: "2026-12-04",
  },
  {
    uei: "HJLSY7RZV8X6",
    recipientName: "DELL MARKETING L.P.",
    ticker: "DELL",
    reason: "Dell Technologies sales subsidiary; USAspending's parent field (Francisco Partners) is wrong",
    verifiedAt: "2026-12-04",
  },
  {
    uei: "N1C5QLNPJLS4",
    recipientName: "DELL FEDERAL SYSTEMS L.P",
    ticker: "DELL",
    reason: "Dell Technologies federal contracting entity (named in Dell's federal terms); parent field (Francisco Partners) is wrong",
    verifiedAt: "2026-12-04",
  },
];
