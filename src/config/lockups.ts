/**
 * IPO lock-up schedules, entered by hand from each company's final prospectus (424B4).
 * Prospectuses describe lock-ups in prose, not in a machine-readable form, so each entry is
 * checked against the filing (`pnpm ingest filing-excerpt TICKER --forms 424B4`) and dated in
 * `verifiedAt`. Share counts are the prospectus's "up to" figures; actual sales can be lower.
 * Facts only: no forecasts or opinions.
 */

export interface LockupRelease {
  /** Fixed calendar date stated in the prospectus (YYYY-MM-DD). */
  date?: string;
  /** For releases tied to an event (an earnings release): the date it happened, once known. */
  actualDate?: string;
  /** For "the earlier of an event or day N" releases: day N, the latest it can happen. */
  noLaterThan?: string;
  /** Where the actual date comes from (the company's results announcement). */
  actualDateSource?: { label: string; url: string };
  /** When it happens, in the prospectus's terms. */
  trigger: string;
  /** "Up to" number of shares released; null if the prospectus gives no number. */
  shares: number | null;
  /** Whose shares. */
  holders: string;
  /** For conditional releases: the condition, and whether it was met (undefined = not yet known). */
  condition?: string;
  conditionMet?: boolean;
}

export interface LockupHolder {
  name: string;
  detail?: string;
  /** e.g. "Class B (paired with Common Units)" */
  instrument: string;
  shares: number;
  /** Combined voting power after the IPO, as the prospectus states (percent). */
  votingPctAfter?: number;
  /** "locked": covered by the lock-up per the prospectus; "free": tradeable; "unknown": not itemized. */
  lockup: "locked" | "free" | "unknown";
}

/** A dated event other than a lock-up release (pricing, option window, pending issuance). */
export interface LockupMilestone {
  date: string;
  title: string;
  detail: string;
  kind: "issuance" | "option" | "pending" | "info";
  shares?: number | null;
  source?: { label: string; url: string };
}

/** A factual note shown as a card (no forecasts or opinions). */
export interface LockupFact {
  label: string;
  title: string;
  body: string;
}

export interface Lockup {
  ticker: string;
  company: string;
  /** "Prospectus dated ...": the pricing date; lock-up periods count from here. */
  prospectusDate: string;
  ipoPriceUsd: number;
  /** Shares sold in the IPO, before the underwriters' option to buy more. */
  sharesOffered: number;
  /** Size of the underwriters' option (overallotment), if any. */
  underwritersOption: number | null;
  /** Total shares outstanding after the IPO, all classes, as stated in the prospectus. */
  sharesOutstandingAfterIpo: number;
  /** What `sharesOutstandingAfterIpo` covers, e.g. "Class A and Class N". */
  sharesOutstandingNote: string;
  prospectusUrl: string;
  /** Short factual description of the lock-up structure. */
  summary: string;
  /** Who can release shares early, per the prospectus. */
  earlyRelease: string;
  verifiedAt: string;
  releases: LockupRelease[];
  /** Principal holders from the prospectus's beneficial ownership table, largest first. */
  holders?: LockupHolder[];
  /** Plain-language explanation of an unusual share structure (e.g. Up-C). */
  structure?: { title: string; paragraphs: string[] };
  milestones?: LockupMilestone[];
  facts?: LockupFact[];
}

export const lockups: Lockup[] = [
  {
    ticker: "QNT",
    company: "Quantinuum Inc.",
    prospectusDate: "2026-06-03",
    ipoPriceUsd: 60,
    sharesOffered: 28_000_000,
    underwritersOption: 4_200_000,
    sharesOutstandingAfterIpo: 260_970_737,
    sharesOutstandingNote:
      "32,862,895 Class A and 228,107,842 Class B; Class B shares are paired with Common Units that can be exchanged one-for-one for Class A",
    prospectusUrl: "https://www.sec.gov/Archives/edgar/data/2110105/000162828026041003/quantinuum-424b4.htm",
    summary:
      "Directors, executive officers and holders of 1% or more of the shares agreed not to sell for 180 days after the prospectus date, in a single release with no staged schedule. A registration rights agreement adds a matching 180-day standoff.",
    earlyRelease: "J.P. Morgan and Morgan Stanley may release any of these shares early, at any time.",
    verifiedAt: "2026-12-04",
    releases: [
      {
        date: "2026-11-30",
        trigger: "180 days after the prospectus date",
        shares: null,
        holders: "Directors, executive officers and holders of 1% or more of the shares (the prospectus gives no single share count)",
      },
    ],
    holders: [
      { name: "Honeywell entities", detail: "95,998,655 held by Honeywell International Inc. and 28,630,074 by Honeywell Holdings International Inc.", instrument: "Class B (paired with Common Units)", shares: 124_628_729, votingPctAfter: 47.8, lockup: "locked" },
      { name: "Entities affiliated with Cambridge Quantum", detail: "Includes 531,720 held by CQ Invest I LLC", instrument: "Class B (paired with Common Units)", shares: 82_884_823, votingPctAfter: 31.8, lockup: "locked" },
      { name: "Other Class B holders", detail: "Not itemized; locked if they hold 1% or more of the shares", instrument: "Class B (paired with Common Units)", shares: 20_594_290, lockup: "unknown" },
      { name: "IPO buyers", detail: "Class A shares sold in the IPO; tradeable from the first trading day", instrument: "Class A", shares: 28_000_000, lockup: "free" },
      { name: "Other Class A holders", detail: "Includes shares issued for assumed restricted share awards; not itemized", instrument: "Class A", shares: 3_820_334, lockup: "unknown" },
      { name: "Dr. Rajeeb Hazra (CEO)", detail: "All directors and executive officers as a group hold the same 1,042,561 shares", instrument: "Class A", shares: 1_042_561, votingPctAfter: 0.4, lockup: "locked" },
    ],
    structure: {
      title: "Up-C structure: why Class B matters",
      paragraphs: [
        "Quantinuum uses an \"Up-C\" structure. The listed company, Quantinuum Inc., owns part of the operating company, Quantinuum Holdings LLC, and pre-IPO owners hold the rest as Common Units, each paired with one share of Class B stock. Class B shares carry one vote each but no economic rights (no dividends).",
        "To sell in the market, a Common Unit holder has Quantinuum Holdings redeem the units for Class A shares one-for-one (or, at the company's election, for cash from a share sale); the matching Class B shares are cancelled. So locked Class B holdings become tradeable Class A shares only through that exchange, which the lock-up blocked until it ended.",
      ],
    },
    milestones: [
      { date: "2026-05-21", title: "CHIPS Act letter of intent", detail: "Non-binding letter of intent with the Department of Commerce for an award of up to $100M, paid in installments. Under its terms Quantinuum would issue equity securities to the Department of Commerce on the award date in the full amount of the award.", kind: "pending", shares: null },
      { date: "2026-06-03", title: "IPO priced", detail: "28,000,000 Class A shares at $60.00 ($1.68B gross), above the revised $53 to $55 range. Prospectus dated June 3, 2026.", kind: "issuance", shares: 28_000_000 },
      { date: "2026-07-03", title: "Underwriters' option window closes", detail: "Underwriters could buy up to 4,200,000 more Class A shares within 30 days of the prospectus date. Whether they did isn't stated in the filings checked.", kind: "option", shares: 4_200_000 },
    ],
    facts: [
      { label: "Lock-up", title: "One release date, no staged schedule", body: "Directors, executive officers and holders of 1% or more of the shares were locked for 180 days after the June 3 prospectus date, so all of them became free to sell on the same day, November 30, 2026. A registration rights agreement imposed a matching 180-day standoff." },
      { label: "Early release", title: "Underwriters could waive it", body: "J.P. Morgan and Morgan Stanley could release any locked shares early, in whole or in part, at any time." },
      { label: "Locked holders", title: "Honeywell and Cambridge Quantum entities", body: "Together they hold 207,513,552 Class B shares, 79.5% of all shares after the IPO and 7.4 times the 28M shares sold in the IPO." },
      { label: "Federal deal", title: "CHIPS award would add shares", body: "If the CHIPS award is finalized, Quantinuum would issue equity to the Department of Commerce for the full award amount (up to $100M)." },
    ],
  },
  {
    ticker: "ANT",
    company: "Anthropic, PBC",
    prospectusDate: "2026-11-18",
    ipoPriceUsd: 83,
    sharesOffered: 980_000_000,
    underwritersOption: 147_000_000,
    sharesOutstandingAfterIpo: 13_219_642_276,
    sharesOutstandingNote: "Class A, N, T, E and F after the IPO and the concurrent Class N private placement",
    prospectusUrl: "https://www.sec.gov/Archives/edgar/data/2130357/000162828026074944/anthropicpbc-424b4.htm",
    summary:
      "Locked shares are released in 23 steps over about a year, some on fixed days and some tied to earnings releases. The amounts include shares from options, RSUs and convertible notes, so together they come to more than the shares outstanding after the IPO. Class N shares sold in the concurrent $26B private placement are not locked up but are restricted securities.",
    earlyRelease:
      "Goldman Sachs and Morgan Stanley may release shares early at any time. From the 195th day after the prospectus date, certain holders may hedge up to 20% of their locked shares (about 719 million in total).",
    verifiedAt: "2026-12-04",
    releases: [
      { trigger: "First trading day after the prospectus date", shares: 315_000_000, holders: "Non-founder directors, officers, and current and former employees and consultants (Class A)", date: "2026-11-19" },
      { trigger: "27th day after the prospectus date", shares: 303_000_000, holders: "174M Class A + 129M Class N", date: "2026-12-15" },
      { trigger: "48th day after the prospectus date", shares: 303_000_000, holders: "174M Class A + 129M Class N", date: "2027-01-05" },
      { trigger: "62nd day after the prospectus date", shares: 353_000_000, holders: "203M Class A + 151M Class N", date: "2027-01-19" },
      { trigger: "76th day after the prospectus date", shares: 353_000_000, holders: "203M Class A + 151M Class N", date: "2027-02-02" },
      { trigger: "Second full trading day after full-year 2026 results are released", shares: 1_700_000_000, holders: "1.5B Class A + 269M Class N" },
      { trigger: "13th day after full-year 2026 results are released", shares: 480_000_000, holders: "275M Class A + 204M Class N" },
      { trigger: "27th day after full-year 2026 results are released", shares: 480_000_000, holders: "275M Class A + 204M Class N" },
      { trigger: "41st day after full-year 2026 results are released", shares: 480_000_000, holders: "275M Class A + 204M Class N" },
      { trigger: "55th day after full-year 2026 results are released", shares: 480_000_000, holders: "275M Class A + 204M Class N" },
      { trigger: "69th day after full-year 2026 results are released", shares: 480_000_000, holders: "275M Class A + 204M Class N" },
      { trigger: "Second full trading day after Q1 2027 results, or May 17, 2027 (180th day) if earlier", shares: 3_000_000_000, holders: "2.7B Class A + 336M Class N", noLaterThan: "2027-05-17" },
      { trigger: "34th day after Q1 2027 results are released", shares: 447_000_000, holders: "137M Class A + 309M Class N" },
      { trigger: "48th day after Q1 2027 results are released", shares: 447_000_000, holders: "137M Class A + 309M Class N" },
      { trigger: "62nd day after Q1 2027 results are released", shares: 447_000_000, holders: "137M Class A + 309M Class N" },
      { trigger: "76th day after Q1 2027 results are released", shares: 447_000_000, holders: "137M Class A + 309M Class N" },
      { trigger: "Second full trading day after Q2 2027 results are released", shares: 558_000_000, holders: "171M Class A + 387M Class N" },
      { trigger: "27th day after Q2 2027 results are released", shares: 502_000_000, holders: "154M Class A + 348M Class N" },
      { trigger: "41st day after Q2 2027 results are released", shares: 502_000_000, holders: "154M Class A + 348M Class N" },
      { trigger: "55th day after Q2 2027 results are released", shares: 502_000_000, holders: "154M Class A + 348M Class N" },
      { trigger: "69th day after Q2 2027 results are released", shares: 502_000_000, holders: "154M Class A + 348M Class N" },
      { trigger: "83rd day after Q2 2027 results are released", shares: 502_000_000, holders: "154M Class A + 348M Class N" },
      { trigger: "Second full trading day after Q3 2027 results, or November 18, 2027 (365th day) if earlier", shares: 1_900_000_000, holders: "1.4B Class A + 503M Class N; includes the co-founders' remaining shares", noLaterThan: "2027-11-18" },
    ],
  },
  {
    ticker: "SPCX",
    company: "Space Exploration Technologies Corp.",
    prospectusDate: "2026-06-11",
    ipoPriceUsd: 135,
    sharesOffered: 555_555_555,
    underwritersOption: 83_333_333,
    sharesOutstandingAfterIpo: 13_075_865_175,
    sharesOutstandingNote:
      "6,824,641,355 Class A and 5,695,668,265 Class B outstanding as of March 31, 2026, plus the 555,555,555 IPO shares, before the underwriters' option",
    prospectusUrl: "https://www.sec.gov/Archives/edgar/data/1181412/000162828026042639/spaceexplorationtechnologi.htm",
    summary:
      "Most locked shares are released in steps tied to earnings releases and fixed days over 180 days; a group of holders has an extended lock-up that releases in steps through the results for the quarter ending June 30, 2027; Elon Musk's shares are locked for 366 days with no early release. Amounts exclude options and RSUs exercised or settled after March 31, 2026.",
    earlyRelease: "Goldman Sachs may release shares early at any time; the prospectus says Mr. Musk's shares have no early-release provisions.",
    verifiedAt: "2026-12-04",
    releases: [
      { actualDate: "2026-08-06", actualDateSource: { label: "Q2 results Aug 4; release Aug 6", url: "https://www.axios.com/2026/08/07/spacex-stocks-unlock-musk" }, trigger: "Second full trading day after the first earnings release", shares: 911_500_000, holders: "Shares under the 180-day lock-up, excluding affiliates" },
      { actualDate: "2026-08-06", actualDateSource: { label: "Condition not met (news)", url: "https://www.ifre.com/equities/2463846/looming-spacex-lockup-expiries-open-the-door-to-avalanche-of-selling" }, trigger: "Second full trading day after the first earnings release, if the price condition was met", shares: 455_800_000, holders: "Additional shares under the 180-day lock-up", condition: "Closing price at least 30% above the $135 IPO price ($175.50) on 5 of the 10 trading days ending on the first earnings release date", conditionMet: false },
      { date: "2026-08-20", trigger: "70th day after the prospectus date", shares: 319_000_000, holders: "7% of shares under the 180-day lock-up, excluding affiliates" },
      { date: "2026-09-09", trigger: "90th day after the prospectus date", shares: 319_000_000, holders: "7% of shares under the 180-day lock-up, excluding affiliates" },
      { date: "2026-09-10", trigger: "91st day after the prospectus date", shares: 59_100_000, holders: "Affiliates' shares under the 180-day lock-up released before this date" },
      { date: "2026-09-24", trigger: "105th day after the prospectus date", shares: 328_400_000, holders: "7% of shares under the 180-day lock-up" },
      { date: "2026-10-09", trigger: "120th day after the prospectus date", shares: 328_400_000, holders: "7% of shares under the 180-day lock-up" },
      { actualDate: "2026-10-22", actualDateSource: { label: "Q3 results Oct 20", url: "https://ir.spacex.com/updates/releases-details/2026/SpaceX-to-Post-Third-Quarter-2026-Results-and-Host-Webcast-on-October-20-2026-2026-QssQGye3im/default.aspx" }, trigger: "Second full trading day after Q3 2026 results", shares: 1_300_000_000, holders: "28% of shares under the 180-day lock-up" },
      { date: "2026-10-24", trigger: "135th day after the prospectus date", shares: 328_400_000, holders: "7% of shares under the 180-day lock-up" },
      { date: "2026-12-08", trigger: "180th day after the prospectus date", shares: 797_600_000, holders: "Remaining shares under the 180-day lock-up, including the 455.8M conditional shares not released in August" },
      { trigger: "Second full trading day after Q4 2026 results", shares: 351_900_000, holders: "20% of extended lock-up shares (other than Mr. Musk)" },
      { date: "2027-03-18", trigger: "280th day after the prospectus date", shares: 176_000_000, holders: "10% of extended lock-up shares (other than Mr. Musk)" },
      { trigger: "Second full trading day after Q1 2027 results", shares: 351_900_000, holders: "20% of extended lock-up shares (other than Mr. Musk)" },
      { date: "2027-05-17", trigger: "340th day after the prospectus date", shares: 176_000_000, holders: "10% of extended lock-up shares (other than Mr. Musk)" },
      { date: "2027-06-12", trigger: "366th day after the prospectus date", shares: 351_900_000, holders: "20% of extended lock-up shares (other than Mr. Musk)" },
      { date: "2027-06-12", trigger: "366th day after the prospectus date", shares: 6_400_000_000, holders: "All shares held by Elon Musk, including Class A issuable on conversion of Class B and 350M Class B shares underlying options" },
      { trigger: "Second full trading day after Q2 2027 results", shares: 351_900_000, holders: "Remaining extended lock-up shares" },
    ],
  },
];
