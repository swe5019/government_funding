import { randomBytes } from "node:crypto";
import { z } from "zod";
import { featureConfig } from "@/config/features";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { digestConfirmEmail } from "@/lib/email/templates";

/** Free weekly email: sign-up (double opt-in), confirmation, unsubscribe, admin summary. */

export const digestInput = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  source: z.string().trim().max(60).regex(/^[a-z0-9:_-]*$/).nullable(),
});

export type SubscribeResult = "confirmation_sent" | "already_subscribed" | "recently_sent";

const newToken = () => randomBytes(24).toString("base64url");

/**
 * Sign up an email. New or not-yet-confirmed addresses get a confirmation email (at most one
 * per confirmResendMinutes); confirmed ones are told they're already subscribed. Someone who
 * unsubscribed and signs up again must confirm again.
 */
export async function subscribeToDigest(input: z.input<typeof digestInput>): Promise<SubscribeResult> {
  const { email, source } = digestInput.parse(input);
  const existing = await prisma.digestSubscriber.findUnique({ where: { email } });
  if (existing?.confirmedAt && !existing.unsubscribedAt) return "already_subscribed";
  const gapMs = featureConfig.digest.confirmResendMinutes * 60_000;
  if (existing?.confirmSentAt && Date.now() - existing.confirmSentAt.getTime() < gapMs) return "recently_sent";

  const sub = existing
    ? await prisma.digestSubscriber.update({
        where: { id: existing.id },
        data: { confirmedAt: null, unsubscribedAt: null, token: newToken(), confirmSentAt: new Date() },
      })
    : await prisma.digestSubscriber.create({ data: { email, source, token: newToken(), confirmSentAt: new Date() } });
  await sendEmail(digestConfirmEmail(sub.email, sub.token));
  return "confirmation_sent";
}

/** Confirm by the link's token. Returns the email, or null for an unknown token. */
export async function confirmDigest(token: string): Promise<string | null> {
  const sub = await prisma.digestSubscriber.findUnique({ where: { token } });
  if (!sub) return null;
  if (!sub.confirmedAt || sub.unsubscribedAt) {
    await prisma.digestSubscriber.update({ where: { id: sub.id }, data: { confirmedAt: new Date(), unsubscribedAt: null } });
  }
  return sub.email;
}

/** Unsubscribe by the link's token. Returns the email, or null for an unknown token. */
export async function unsubscribeDigest(token: string): Promise<string | null> {
  const sub = await prisma.digestSubscriber.findUnique({ where: { token } });
  if (!sub) return null;
  if (!sub.unsubscribedAt) await prisma.digestSubscriber.update({ where: { id: sub.id }, data: { unsubscribedAt: new Date() } });
  return sub.email;
}

export interface DigestSummary {
  confirmed: number;
  pending: number;
  unsubscribed: number;
  last7Days: number;
  bySource: { source: string; n: number }[];
}

export async function getDigestSummary(): Promise<DigestSummary> {
  const active = { confirmedAt: { not: null }, unsubscribedAt: null };
  const [confirmed, pending, unsubscribed, last7Days, sources] = await Promise.all([
    prisma.digestSubscriber.count({ where: active }),
    prisma.digestSubscriber.count({ where: { confirmedAt: null, unsubscribedAt: null } }),
    prisma.digestSubscriber.count({ where: { unsubscribedAt: { not: null } } }),
    prisma.digestSubscriber.count({ where: { ...active, createdAt: { gt: new Date(Date.now() - 7 * 86_400_000) } } }),
    prisma.digestSubscriber.groupBy({ by: ["source"], where: active, _count: true, orderBy: { _count: { source: "desc" } } }),
  ]);
  return {
    confirmed,
    pending,
    unsubscribed,
    last7Days,
    bySource: sources.map((s) => ({ source: s.source ?? "unknown", n: s._count })),
  };
}
