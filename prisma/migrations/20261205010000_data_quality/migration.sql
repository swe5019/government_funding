-- CreateTable
CREATE TABLE "DataQualityRun" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ,
    "awardsChecked" INTEGER NOT NULL DEFAULT 0,
    "awardMismatches" INTEGER NOT NULL DEFAULT 0,
    "companiesChecked" INTEGER NOT NULL DEFAULT 0,
    "companyMismatches" INTEGER NOT NULL DEFAULT 0,
    "publicShare" DECIMAL(6,4),
    "unclassifiedShare" DECIMAL(6,4),

    CONSTRAINT "DataQualityRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataQualityCheck" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "ours" TEXT,
    "theirs" TEXT,
    "status" TEXT NOT NULL,

    CONSTRAINT "DataQualityCheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DataQualityRun_startedAt_idx" ON "DataQualityRun"("startedAt");

-- CreateIndex
CREATE INDEX "DataQualityCheck_runId_idx" ON "DataQualityCheck"("runId");

-- AddForeignKey
ALTER TABLE "DataQualityCheck" ADD CONSTRAINT "DataQualityCheck_runId_fkey" FOREIGN KEY ("runId") REFERENCES "DataQualityRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

