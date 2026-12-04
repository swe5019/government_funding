import { createJsonFetcher } from "@/lib/sources/http";
import { padCik } from "./client";

/**
 * Shares outstanding as companies report them in XBRL: the cover-page figure
 * (dei:EntityCommonStockSharesOutstanding, "as of" a recent date) and, when a company doesn't
 * report that without a share-class breakdown, the balance-sheet figure
 * (us-gaap:CommonStockSharesOutstanding). SEC's companyconcept API omits class-dimensioned
 * facts, so multi-class companies may only have the second, or neither.
 */
export interface SharePoint {
  asOf: string;
  shares: number;
  form: string;
  filedAt: string;
  accession: string;
  concept: string;
}

interface ConceptFile {
  units?: { shares?: { end: string; val: number; accn: string; form: string; filed: string }[] };
}

let fetcher: ReturnType<typeof createJsonFetcher> | undefined;
function getJson<T>(url: string): Promise<T> {
  const ua = process.env.SEC_USER_AGENT;
  if (!ua || !ua.includes("@")) throw new Error('SEC_USER_AGENT must be set to "<App name> <contact email>"');
  fetcher ??= createJsonFetcher({ minGapMs: 125, headers: { "user-agent": ua } });
  return fetcher<T>(url);
}

const CONCEPTS = [
  ["dei", "EntityCommonStockSharesOutstanding"],
  ["us-gaap", "CommonStockSharesOutstanding"],
] as const;

/** One point per as-of date (the latest filing wins), oldest first. Empty if not reported. */
export async function fetchSharesOutstanding(cik: string): Promise<SharePoint[]> {
  for (const [tax, concept] of CONCEPTS) {
    let file: ConceptFile;
    try {
      file = await getJson<ConceptFile>(`https://data.sec.gov/api/xbrl/companyconcept/CIK${padCik(cik)}/${tax}/${concept}.json`);
    } catch (err) {
      if (err instanceof Error && /-> 404/.test(err.message)) continue;
      throw err;
    }
    const points = parseConcept(file, `${tax}:${concept}`);
    if (points.length) return points;
  }
  return [];
}

export function parseConcept(file: ConceptFile, concept: string): SharePoint[] {
  const byDate = new Map<string, SharePoint>();
  for (const u of file.units?.shares ?? []) {
    if (!(u.val > 0)) continue;
    const prev = byDate.get(u.end);
    if (prev && prev.filedAt >= u.filed) continue;
    byDate.set(u.end, { asOf: u.end, shares: u.val, form: u.form, filedAt: u.filed, accession: u.accn, concept });
  }
  return [...byDate.values()].sort((a, b) => a.asOf.localeCompare(b.asOf));
}
