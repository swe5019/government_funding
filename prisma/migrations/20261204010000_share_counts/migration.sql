-- CreateTable
CREATE TABLE "ShareCount" (
    "companyCik" TEXT NOT NULL,
    "asOf" DATE NOT NULL,
    "shares" BIGINT NOT NULL,
    "form" TEXT NOT NULL,
    "accession" TEXT NOT NULL,
    "filedAt" DATE NOT NULL,
    "concept" TEXT NOT NULL,

    CONSTRAINT "ShareCount_pkey" PRIMARY KEY ("companyCik","asOf")
);

-- CreateIndex
CREATE INDEX "SecFiling_companyCik_form_idx" ON "SecFiling"("companyCik", "form");

-- AddForeignKey
ALTER TABLE "ShareCount" ADD CONSTRAINT "ShareCount_companyCik_fkey" FOREIGN KEY ("companyCik") REFERENCES "Company"("cik") ON DELETE CASCADE ON UPDATE CASCADE;

