import Link from "next/link";
import { formatDate, formatDateTime, formatUsdCompact } from "@/lib/format";
import { dataConfig } from "@/config/data";
import { getFreshness } from "@/lib/recipients";
import type { Viewer } from "@/lib/gating/viewer";

/** "Last updated" line required on every data view. */
export async function LastUpdated({ viewer }: { viewer: Viewer }) {
  const fresh = await getFreshness();
  const minAward = dataConfig.minAwardUsd;
  const delay = viewer.entitlements.dataDelayDays;
  return (
    <p className="text-xs text-muted">
      {fresh ? (
        <>
          Last updated {formatDateTime(fresh.lastSuccessfulAt)} · source records modified through{" "}
          {formatDate(fresh.dataThrough)}
        </>
      ) : (
        <>No data loaded yet</>
      )}
      {minAward > 0 && (
        <>
          {" "}
          · Only awards with a lifetime value of {formatUsdCompact(minAward)} or more, so smaller contracts are not counted (
          <Link href="/methodology#coverage" className="underline underline-offset-2">
            what&rsquo;s covered
          </Link>
          )
        </>
      )}
      {delay > 0 && (
        <>
          {" "}
          · Free plan: records appear {delay} days after publication.{" "}
          <Link href="/pricing?from=freshness" className="text-accent underline underline-offset-2">
            Get daily updates with Pro
          </Link>
        </>
      )}
    </p>
  );
}
