-- CreateTable
CREATE TABLE "DigestSubscriber" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "source" TEXT,
    "confirmedAt" TIMESTAMPTZ,
    "unsubscribedAt" TIMESTAMPTZ,
    "confirmSentAt" TIMESTAMPTZ,
    "lastDigestSentAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "DigestSubscriber_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DigestSubscriber_email_key" ON "DigestSubscriber"("email");

-- CreateIndex
CREATE UNIQUE INDEX "DigestSubscriber_token_key" ON "DigestSubscriber"("token");

-- CreateIndex
CREATE INDEX "DigestSubscriber_createdAt_idx" ON "DigestSubscriber"("createdAt");

