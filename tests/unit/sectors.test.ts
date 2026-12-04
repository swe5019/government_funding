import { describe, expect, it } from "vitest";
import { programs } from "@/config/programs";
import { sectors } from "@/config/sectors";
import { assistanceFilterLooksBroken } from "@/jobs/usaspending";
import { rulesToSql } from "@/lib/programs/rules";

describe("sectors config", () => {
  it("has unique slugs, ends with a catch-all, and every other sector has real rules", () => {
    const slugs = programs.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(sectors.at(-1)!.slug).toBe("sector-unclassified");
    expect(sectors.at(-1)!.rules.everything).toBe(true);
    for (const s of sectors.slice(0, -1)) {
      expect(s.kind).toBe("sector");
      expect(s.rules.everything).toBeFalsy();
      expect((s.rules.naicsPrefixes?.length ?? 0) + (s.rules.assistanceFromAgencies?.length ?? 0) + (s.rules.assistanceListings?.length ?? 0)).toBeGreaterThan(0);
      for (const n of s.rules.naicsPrefixes ?? []) expect(n).toMatch(/^\d{2,6}$/);
    }
  });

  it("specific manufacturing sectors come before the broad manufacturing sector", () => {
    const at = (slug: string) => sectors.findIndex((s) => s.slug === slug);
    expect(at("sector-aerospace-defense")).toBeLessThan(at("sector-industrial-manufacturing"));
    expect(at("sector-electronics-semiconductors")).toBeLessThan(at("sector-industrial-manufacturing"));
    expect(at("sector-it-software")).toBeLessThan(at("sector-telecom-media"));
    expect(at("sector-it-software")).toBeLessThan(at("sector-professional-services"));
  });
});

describe("rule SQL for sectors", () => {
  it("catch-all and assistance-by-agency rules", () => {
    expect(rulesToSql({ everything: true }).sql).toBe("TRUE");
    const { sql, params } = rulesToSql({ naicsPrefixes: ["62"], assistanceFromAgencies: ["075"] });
    expect(sql).toContain(`a.category NOT IN ('CONTRACT', 'IDV')`);
    expect(params).toEqual([["075"], ["62%"]]);
  });
});

describe("grants data check", () => {
  it("flags last-modified returning nothing while action-date returns rows", () => {
    expect(assistanceFilterLooksBroken({ "assistance:last_modified_date": 0, "assistance:action_date": 12 })).toBe(true);
    expect(assistanceFilterLooksBroken({ "assistance:last_modified_date": 3, "assistance:action_date": 12 })).toBe(false);
    expect(assistanceFilterLooksBroken({ "assistance:last_modified_date": 0, "assistance:action_date": 0 })).toBe(false);
    expect(assistanceFilterLooksBroken({})).toBe(false);
  });
});
