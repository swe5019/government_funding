import { unsubscribeDigest } from "@/lib/digest";

/** One-click unsubscribe (RFC 8058) from the mail client's List-Unsubscribe button. */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const email = token ? await unsubscribeDigest(token) : null;
  return new Response(email ? "Unsubscribed" : "Unknown link", { status: email ? 200 : 404 });
}
