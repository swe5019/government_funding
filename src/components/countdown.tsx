"use client";

import { useEffect, useState } from "react";

/** Live days/hours/minutes/seconds to `target` (ISO with offset); shows "Ended" after it passes. */
export function Countdown({ target, endedLabel }: { target: string; endedLabel: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // Start after hydration (the server render shows "--"), then tick every second.
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const diff = now === null ? null : Date.parse(target) - now;
  if (diff !== null && diff <= 0) return <p className="text-lg font-semibold text-green-700">{endedLabel}</p>;
  const part = (ms: number, unit: number, mod: number) => (diff === null ? "--" : String(Math.floor(ms / unit) % mod));
  const units: [string, string][] = [
    [diff === null ? "--" : String(Math.floor(diff / 86_400_000)), "Days"],
    [part(diff ?? 0, 3_600_000, 24).padStart(2, "0"), "Hours"],
    [part(diff ?? 0, 60_000, 60).padStart(2, "0"), "Min"],
    [part(diff ?? 0, 1000, 60).padStart(2, "0"), "Sec"],
  ];
  return (
    <div className="flex flex-wrap items-start gap-3" role="timer" aria-live="off">
      {units.map(([v, label], i) => (
        <div key={label} className="flex items-start gap-3">
          {i > 0 && <span className="pt-1 font-mono text-2xl text-muted">:</span>}
          <div className="text-center">
            <div className="font-mono text-4xl font-semibold tabular-nums text-red-600">{v}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
