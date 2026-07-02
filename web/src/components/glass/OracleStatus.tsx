"use client";

import { useState } from "react";

import { useOracleStatus, type FeedStatus, type OracleDotStatus } from "@/hooks/useOracleStatus";
import { formatAgeSeconds, shortenAddress } from "@/lib/format";
import { Card } from "@/components/ui/Card";
import { StatusDot } from "@/components/ui/StatusDot";

const BASESCAN = "https://basescan.org/address";

function dotStatus(s: OracleDotStatus): "green" | "amber" | "red" | "unknown" {
  if (s === "grey") return "unknown";
  return s;
}

function FreshnessCell({
  feedCount,
  worstAgeSec,
  freshnessExposed,
  feeds,
  chainTimestamp,
}: {
  feedCount: number;
  worstAgeSec: number | undefined;
  freshnessExposed: boolean;
  feeds: FeedStatus[];
  chainTimestamp: number | undefined;
}) {
  const [open, setOpen] = useState(false);

  if (!freshnessExposed) {
    return <span className="text-zinc-500">not exposed</span>;
  }

  if (feedCount === 0) {
    return <span className="text-zinc-500">—</span>;
  }

  const label =
    worstAgeSec !== undefined
      ? formatAgeSeconds(worstAgeSec)
      : chainTimestamp === undefined
        ? "—"
        : "—";

  const tooltip = `Underlying feed age (worst of ${feedCount})`;

  return (
    <div className="relative">
      <button
        type="button"
        className="font-mono text-xs tabular-nums text-zinc-300 underline decoration-dotted decoration-zinc-600 underline-offset-2 hover:text-zinc-100"
        title={tooltip}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <span className="ml-1 text-zinc-500">({feedCount})</span>
      </button>
      {open ? (
        <div className="absolute right-0 z-10 mt-2 w-72 rounded-lg border border-zinc-700 bg-zinc-950 p-3 text-left text-xs shadow-xl">
          <p className="mb-2 font-medium text-zinc-400">{tooltip}</p>
          <ul className="space-y-2">
            {feeds.map((f) => (
              <li key={`${f.slot}-${f.address}`} className="border-b border-zinc-800/80 pb-2 last:border-0">
                <div className="font-mono text-zinc-500">{f.slot}</div>
                <div className="text-zinc-300">{f.description ?? "—"}</div>
                <div className="font-mono text-[10px] text-zinc-500">{shortenAddress(f.address, 6)}</div>
                <div className="tabular-nums text-zinc-400">
                  {f.readFailed
                    ? "read failed"
                    : f.ageSec !== undefined
                      ? formatAgeSeconds(f.ageSec)
                      : "—"}
                  {f.heartbeatSec !== undefined
                    ? ` · SLA ${f.heartbeatSec}s`
                    : " · no SLA"}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function SkeletonRows() {
  return (
    <>
      {[0, 1].map((i) => (
        <tr key={i} className="animate-pulse border-b border-zinc-800/60">
          <td colSpan={5} className="py-4">
            <div className="h-4 w-full rounded bg-zinc-800/80" />
          </td>
        </tr>
      ))}
    </>
  );
}

export function OracleStatus() {
  const { rows, chainBlockNumber, chainTimestamp, isLoading } = useOracleStatus();

  return (
    <Card title="Oracle status">
      <p className="mb-4 text-sm text-zinc-400">
        Morpho <span className="font-mono text-xs text-zinc-500">IOracle.price()</span> and
        underlying Chainlink feed ages
        {chainBlockNumber !== undefined ? (
          <>
            {" "}
            · chain block{" "}
            <span className="font-mono text-xs text-zinc-500">{chainBlockNumber.toString()}</span>
          </>
        ) : null}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-xs uppercase tracking-wide text-zinc-500">
              <th className="pb-3 pr-4 font-medium">Market</th>
              <th className="pb-3 pr-4 font-medium">Oracle</th>
              <th className="pb-3 pr-4 font-medium text-right">Price</th>
              <th className="pb-3 pr-4 font-medium text-right">Freshness</th>
              <th className="pb-3 font-medium text-center">Status</th>
            </tr>
          </thead>
          <tbody className="text-zinc-200">
            {isLoading ? (
              <SkeletonRows />
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-zinc-500">
                  No approved markets configured.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.marketId}
                  className={`border-b border-zinc-800/60 last:border-0 ${row.readFailed ? "opacity-70" : ""}`}
                >
                  <td className="py-3.5 pr-4">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-xs text-zinc-300">
                        {row.collateralSymbol}
                      </span>
                      <span className="font-medium text-zinc-100">{row.label}</span>
                    </div>
                  </td>
                  <td className="py-3.5 pr-4">
                    {row.oracleAddress ? (
                      <a
                        href={`${BASESCAN}/${row.oracleAddress}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-xs text-emerald-500/90 hover:text-emerald-400"
                      >
                        {shortenAddress(row.oracleAddress, 6)}
                      </a>
                    ) : (
                      <span className="text-zinc-500">—</span>
                    )}
                  </td>
                  <td
                    className="py-3.5 pr-4 text-right font-mono tabular-nums"
                    title={
                      row.priceRaw !== undefined &&
                      row.loanDecimals !== undefined &&
                      row.collateralDecimals !== undefined
                        ? `${row.priceRaw.toString()} @ scale 36+${row.loanDecimals}-${row.collateralDecimals}`
                        : undefined
                    }
                  >
                    {row.readFailed || row.priceFormatted === undefined ? "—" : row.priceFormatted}
                  </td>
                  <td className="py-3.5 pr-4 text-right">
                    <FreshnessCell
                      feedCount={row.feedCount}
                      worstAgeSec={row.worstAgeSec}
                      freshnessExposed={row.freshnessExposed}
                      feeds={row.feeds}
                      chainTimestamp={chainTimestamp}
                    />
                  </td>
                  <td className="py-3.5 text-center">
                    <StatusDot
                      status={dotStatus(row.status)}
                      label={row.statusReason}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
