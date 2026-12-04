import type { ProgramConfig } from "./programs";

/**
 * Industry sectors covering every award. Contracts are classified by their NAICS industry code
 * (the government's own code on the award); grants and other assistance, which have no NAICS
 * code, by awarding agency where the agency's purpose is clear. Each award belongs to exactly
 * one sector: the FIRST one in this list whose rules match, ending with Unclassified, so sector
 * totals add up to the site total. Order matters: specific sectors come before broad ones.
 * Agency codes are USAspending toptier codes.
 */
const AG = {
  HHS: "075",
  VA: "036",
  DOE: "089",
  DOT: "069",
  USDA: "012",
  ED: "091",
  NSF: "049",
  HUD: "086",
  TREASURY: "020",
  DHS: "070",
  DOJ: "015",
  LABOR: "1601",
  EPA: "068",
  INTERIOR: "014",
  DOD: "097",
  NASA: "080",
  FCC: "027",
  SSA: "028",
  PBGC: "1602",
  STATE: "019",
  USAID: "072",
  MCC: "524",
  USAGM: "514",
} as const;

/** Commerce's Broadband Equity, Access, and Deployment (BEAD) program. */
const BEAD_LISTING = "11.035";

const SRC = "https://www.census.gov/naics/";
/** Description plus how the sector is assigned, from its rules. */
function how(text: string, rules: ProgramConfig["rules"]): string {
  const byNaics = !!rules.naicsPrefixes?.length;
  const byAgency = !!(rules.assistanceFromAgencies?.length || rules.assistanceListings?.length);
  const basis =
    byNaics && byAgency
      ? "Contracts are classified by their NAICS industry code; grants and other assistance by awarding agency or program."
      : byNaics
        ? "Classified by the award's NAICS industry code."
        : byAgency
          ? "Grants and other assistance, classified by awarding agency or program."
          : "Every award not placed in another sector.";
  return `${text} ${basis} Every award on the site is in exactly one sector.`;
}

function sector(slug: string, name: string, description: string, rules: ProgramConfig["rules"]): ProgramConfig {
  return { slug: `sector-${slug}`, kind: "sector", name, description: how(description, rules), sourceUrl: SRC, rules };
}

export const sectors: ProgramConfig[] = [
  sector("aerospace-defense", "Aerospace & defense", "Aircraft, missiles, space vehicles, ships, military vehicles and ammunition, and grants from the Defense Department.", {
    naicsPrefixes: ["3364", "3366", "336992", "332992", "332993", "332994", "332995"],
    assistanceFromAgencies: [AG.DOD],
  }),
  sector("electronics-semiconductors", "Electronics & semiconductors", "Computers, communications equipment, semiconductors, navigation and electronic instruments.", {
    naicsPrefixes: ["334"],
  }),
  sector("pharma-biotech", "Pharmaceuticals & biotech", "Drugs, vaccines and biological products.", { naicsPrefixes: ["3254"] }),
  sector("energy-utilities", "Energy & utilities", "Oil, gas, mining, electric and water utilities, fuels, and grants from the Department of Energy.", {
    naicsPrefixes: ["21", "22", "324"],
    assistanceFromAgencies: [AG.DOE],
  }),
  sector("industrial-manufacturing", "Industrial & other manufacturing", "All other manufacturing: machinery, metals, chemicals, vehicles, equipment.", {
    naicsPrefixes: ["31", "32", "33"],
  }),
  sector("it-software", "IT services & software", "Computer systems design and integration, software, data processing and hosting.", {
    naicsPrefixes: ["5415", "5112", "5132", "518", "519"],
  }),
  sector("telecom-media", "Telecom & media", "Telecommunications, broadcasting, publishing, and broadband grants (FCC programs and Commerce's BEAD program).", {
    naicsPrefixes: ["51"],
    assistanceFromAgencies: [AG.FCC],
    assistanceListings: [BEAD_LISTING],
  }),
  sector("professional-services", "Professional, scientific & engineering services", "Engineering, R&D, consulting, legal, accounting and other professional services.", {
    naicsPrefixes: ["54"],
  }),
  sector("health-care", "Health care", "Hospitals, health services and managed care, and grants from HHS and Veterans Affairs.", {
    naicsPrefixes: ["62"],
    assistanceFromAgencies: [AG.HHS, AG.VA],
  }),
  sector("construction", "Construction & engineering", "Buildings, infrastructure and specialty construction.", { naicsPrefixes: ["23"] }),
  sector("transportation-logistics", "Transportation & logistics", "Air, sea, rail and truck transport, warehousing and delivery, and grants from the Department of Transportation.", {
    naicsPrefixes: ["48", "49"],
    assistanceFromAgencies: [AG.DOT],
  }),
  sector("facilities-support", "Facilities, support & environmental services", "Facilities management, security, staffing and waste/remediation services, and EPA grants.", {
    naicsPrefixes: ["56"],
    assistanceFromAgencies: [AG.EPA],
  }),
  sector("distribution", "Wholesale & retail distribution", "Wholesale distributors (including drug and medical supply) and retailers.", {
    naicsPrefixes: ["42", "44", "45"],
  }),
  sector("financial-insurance", "Financial services & insurance", "Banking, insurance, payment and financial services, and Treasury grants.", {
    naicsPrefixes: ["52"],
    assistanceFromAgencies: [AG.TREASURY],
  }),
  sector("real-estate", "Real estate & housing", "Leasing, real estate services, and HUD housing grants.", {
    naicsPrefixes: ["53"],
    assistanceFromAgencies: [AG.HUD],
  }),
  sector("education-research", "Education & research", "Schools, universities and training, and grants from the Department of Education, NSF, NASA and the Department of Labor.", {
    naicsPrefixes: ["61"],
    assistanceFromAgencies: [AG.ED, AG.NSF, AG.NASA, AG.LABOR],
  }),
  sector("agriculture", "Agriculture & food", "Farming, forestry and fishing, and USDA grants.", {
    naicsPrefixes: ["11"],
    assistanceFromAgencies: [AG.USDA],
  }),
  sector("public-safety", "Public safety & government", "Public administration and justice, and grants from DHS (including FEMA) and the Justice Department.", {
    naicsPrefixes: ["92"],
    assistanceFromAgencies: [AG.DHS, AG.DOJ],
  }),
  sector("natural-resources", "Land & natural resources", "Grants from the Department of the Interior.", { assistanceFromAgencies: [AG.INTERIOR] }),
  sector("other-services", "Other services", "Hospitality, food service, repair, recreation and other services.", { naicsPrefixes: ["55", "71", "72", "81"] }),
  sector("social-benefits", "Social Security & pensions", "Benefit payments from the Social Security Administration and the Pension Benefit Guaranty Corporation (reported as aggregate payments, not to companies).", {
    assistanceFromAgencies: [AG.SSA, AG.PBGC],
  }),
  sector("international", "International affairs & aid", "Foreign assistance from the State Department, USAID, the Millennium Challenge Corporation and the U.S. Agency for Global Media.", {
    assistanceFromAgencies: [AG.STATE, AG.USAID, AG.MCC, AG.USAGM],
  }),
  sector("unclassified", "Unclassified", "Awards with no industry code whose agency doesn't map to a sector (mostly grants from agencies with mixed purposes).", {
    everything: true,
  }),
];
