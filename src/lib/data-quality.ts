import { prisma } from "@/lib/db";

/** Data-quality runs from src/jobs/reconcile.ts, newest first, with the latest run's problems. */
export async function getDataQuality(historyLimit = 12) {
  const runs = await prisma.dataQualityRun.findMany({ where: { finishedAt: { not: null } }, orderBy: { startedAt: "desc" }, take: historyLimit });
  const latest = runs[0] ?? null;
  const problems = latest ? await prisma.dataQualityCheck.findMany({ where: { runId: latest.id }, orderBy: [{ kind: "asc" }, { item: "asc" }], take: 200 }) : [];
  return { runs, latest, problems };
}

/** The latest finished run's headline numbers, for the public methodology page. */
export async function getLatestReconcile() {
  return prisma.dataQualityRun.findFirst({
    where: { finishedAt: { not: null } },
    orderBy: { startedAt: "desc" },
    select: { finishedAt: true, awardsChecked: true, awardMismatches: true, companiesChecked: true, companyMismatches: true, publicShare: true, unclassifiedShare: true },
  });
}
