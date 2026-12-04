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
