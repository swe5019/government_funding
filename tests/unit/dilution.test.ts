import { describe, expect, it } from "vitest";
import { lockups } from "@/config/lockups";
import { scheduleFor, shareChange, upcomingReleases } from "@/lib/dilution";
import { parseConcept } from "@/lib/sources/edgar/xbrl";

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

describe("lock-up data (src/config/lockups.ts)", () => {
  for (const l of lockups) {
    it(`${l.ticker}: "Nth day after the prospectus date" rows match the prospectus date`, () => {
      for (const r of l.releases) {
        const m = /^(\d+)(?:st|nd|rd|th) day after the prospectus date/.exec(r.trigger);
        if (m) expect(r.date, r.trigger).toBe(addDays(l.prospectusDate, Number(m[1])));
        const by = /\((\d+)(?:st|nd|rd|th) day\)/.exec(r.trigger);
        if (by) expect(r.noLaterThan, r.trigger).toBe(addDays(l.prospectusDate, Number(by[1])));
      }
    });
    it(`${l.ticker}: every row has a date rule and sane numbers`, () => {
      for (const r of l.releases) {
        expect(r.trigger.length).toBeGreaterThan(5);
        if (r.shares !== null) expect(r.shares).toBeGreaterThan(0);
        expect([r.date, r.actualDate].filter(Boolean).length).toBeLessThanOrEqual(1);
      }
      expect(l.sharesOffered).toBeLessThan(l.sharesOutstandingAfterIpo);
      expect(l.prospectusUrl).toMatch(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\//);
    });
  }

  it("QNT's single 180-day lock-up ended on Nov 30, 2026 (prospectus dated June 3)", () => {
    const qnt = lockups.find((l) => l.ticker === "QNT")!;
    expect(qnt.releases.map((r) => r.date)).toEqual(["2026-11-30"]);
  });
});

describe("scheduleFor", () => {
  const spcx = lockups.find((l) => l.ticker === "SPCX")!;
  it("marks past, not-triggered, next and pending releases", () => {
    const rows = scheduleFor(spcx, "2026-12-04");
    const status = (i: number) => rows[i].status;
    expect(status(0)).toBe("released"); // Aug 6 (actual date)
    expect(status(1)).toBe("not_triggered"); // conditional 455.8M
    const next = rows.find((r) => r.status === "next")!;
    expect(next.date).toBe("2026-12-08");
    expect(next.release.shares).toBe(797_600_000);
    expect(rows.filter((r) => r.status === "next")).toHaveLength(1);
    expect(rows.filter((r) => r.status === "pending").every((r) => !r.release.date)).toBe(true);
  });
  it("a 'no later than' release stays pending until that date passes", () => {
    const ant = lockups.find((l) => l.ticker === "ANT")!;
    const q1 = scheduleFor(ant, "2026-12-04").find((r) => r.release.noLaterThan === "2027-05-17")!;
    expect(q1.status).toBe("pending");
    expect(scheduleFor(ant, "2027-05-18").find((r) => r.index === q1.index)!.status).toBe("released");
  });
  it("the calendar lists only future or pending releases, soonest first", () => {
    const up = upcomingReleases("2026-12-04");
    expect(up[0].date).toBe("2026-12-08");
    const dated = up.filter((r) => r.date).map((r) => r.date!);
    expect([...dated].sort()).toEqual(dated);
    expect(up.some((r) => r.lockup.ticker === "QNT")).toBe(false);
  });
});

describe("share counts", () => {
  it("parseConcept keeps the latest filing per date and drops zeros", () => {
    const points = parseConcept(
      {
        units: {
          shares: [
            { end: "2025-03-11", val: 100, accn: "a", form: "10-K", filed: "2025-03-12" },
            { end: "2025-03-11", val: 105, accn: "b", form: "10-K/A", filed: "2025-04-01" },
            { end: "2024-11-11", val: 80, accn: "c", form: "10-Q", filed: "2024-11-12" },
            { end: "2024-08-01", val: 0, accn: "d", form: "10-Q", filed: "2024-08-02" },
          ],
        },
      },
      "dei:EntityCommonStockSharesOutstanding",
    );
    expect(points.map((p) => [p.asOf, p.shares])).toEqual([
      ["2024-11-11", 80],
      ["2025-03-11", 105],
    ]);
  });
  it("shareChange compares the latest point with the last one at least N years earlier", () => {
    const p = (d: string, n: number) => ({ asOf: new Date(`${d}T00:00:00Z`), shares: n, form: "10-Q", accession: d, filedAt: new Date() });
    const h = [p("2024-08-09", 69_963_977), p("2025-08-07", 219_164_818), p("2026-08-11", 570_552_341)];
    expect(shareChange(h, 1)!.from.shares).toBe(219_164_818);
    expect(shareChange(h, 2)!.change).toBeCloseTo(570_552_341 / 69_963_977 - 1, 6);
    expect(shareChange(h.slice(0, 1), 1)).toBeNull();
  });
});
