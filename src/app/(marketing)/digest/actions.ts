"use server";

import { redirect } from "next/navigation";
import { digestInput, subscribeToDigest, unsubscribeDigest, type SubscribeResult } from "@/lib/digest";

const cleanSource = (v: FormDataEntryValue | null) =>
  String(v ?? "").toLowerCase().replace(/[^a-z0-9:_-]/g, "").slice(0, 60);

/** Sign up for the free weekly email from any page's form. */
export async function subscribeDigestAction(form: FormData) {
  // Bots fill every field; people never see this one.
  if (String(form.get("website") ?? "")) redirect("/digest?status=sent");
  const parsed = digestInput.safeParse({ email: String(form.get("email") ?? ""), source: cleanSource(form.get("source")) || "digest" });
  if (!parsed.success) redirect("/digest?status=invalid");
  let result: SubscribeResult;
  try {
    result = await subscribeToDigest(parsed.data);
  } catch (err) {
    console.error("digest sign-up failed", err);
    redirect("/digest?status=error");
  }
  redirect(`/digest?status=${result === "already_subscribed" ? "already" : "sent"}`);
}

export async function unsubscribeDigestAction(form: FormData) {
  const email = await unsubscribeDigest(String(form.get("token") ?? ""));
  redirect(email ? "/digest?status=unsubscribed" : "/digest?status=badlink");
}
