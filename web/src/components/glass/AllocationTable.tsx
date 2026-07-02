"use client";

import { useAllocations } from "@/hooks/useAllocations";
import { formatPct, formatUsd, formatUsdCompact } from "@/lib/format";
import { Card } from "@/components/ui/Card";
import { StatusDot } from "@/components/ui/StatusDot";

function capTooltip(
  absoluteCap: bigint | undefined,
  relativeCap: bigint | undefined,
  bindingCapValue: bigint | undefined,
  decimals: number,
): string | undefined {
  if (absoluteCap === undefined) return undefined;
  const abs = formatUsd(absoluteCap, decimals);
  const rel = relativeCap !== undefined ? formatPct(relativeCap, 0) : "—";
  const bind =
    bindingCapValue !== undefined ? formatUsd(bindingCapValue, decimals) : "—";
  return `Absolute: ${abs} · Relative: ${rel} · Binding: ${bind} (min)`;
}

function UtilizationBar({
  pct,
  readFailed,
}: {
  pct: number | null;
  readFailed: boolean;
}) {
  if (readFailed || pct === null) {
    return <span className="text-zinc-500">—</span>;
  }

  const clamped = Math.min(100, pct);
  const label = `${pct.toFixed(1)}%`;

  return (
    <div className="flex flex-col items-end gap-1" title={pct > 100 ? `${label} (exceeds binding cap)` : label}>
      <span className="font-mono text-xs tabular-nums text-zinc-300">{label}</span>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full rounded-full ${pct > 100 ? "bg-amber-500" : "bg-emerald-500/80"}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: "active" | "cap0" | "error" }) {
  if (status === "error") {
    return (
      <span className="rounded-full border border-red-900/60 bg-red-950/40 px-2 py-0.5 text-xs text-red-300">
        Error
      </span>
    );
  }
  if (status === "cap0") {
    return (
      <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-500">
        Cap 0
      </span>
    );
  }
  return (
    <span className="rounded-full border border-emerald-900/50 bg-emerald-950/30 px-2 py-0.5 text-xs text-emerald-400">
      Active
    </span>
  );
}

function SkeletonRows() {
  return (
    <>
      {[0, 1].map((i) => (
        <tr key={i} className="border-b border-zinc-800/60 animate-pulse">
          <td colSpan={6} className="py-4">
            <div className="h-4 w-full rounded bg-zinc-800/80" />
          </td>
        </tr>
      ))}
    </>
  );
}

export function AllocationTable() {
  const {
    rows,
    adapter,
    idle,
    totalAllocated,
    totalAssets,
    assetDecimals,
    isLoading,
  } = useAllocations();

  return (
    <Card title="Market allocations">
      <p className="mb-4 text-sm text-zinc-400">
        Approved markets · allocated via{" "}
        <span className="font-mono text-xs text-zinc-500">expectedSupplyAssets</span>
        · cap utilization via{" "}
        <span className="font-mono text-xs text-zinc-500">allocation(id)</span>
        {adapter ? (
          <>
            {" "}
            · adapter{" "}
            <span className="font-mono text-xs text-zinc-500">
              {adapter.slice(0, 6)}…{adapter.slice(-4)}
            </span>
          </>
        ) : null}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-xs uppercase tracking-wide text-zinc-500">
              <th className="pb-3 pr-4 font-medium">Market</th>
              <th className="pb-3 pr-4 font-medium">Oracle</th>
              <th className="pb-3 pr-4 font-medium text-right">Allocated</th>
              <th className="pb-3 pr-4 font-medium text-right">Cap</th>
              <th className="pb-3 pr-4 font-medium text-right">Utilization</th>
              <th className="pb-3 font-medium text-center">Status</th>
            </tr>
          </thead>
          <tbody className="text-zinc-200">
            {isLoading ? (
              <SkeletonRows />
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-zinc-500">
                  No approved markets configured.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const rowMuted = row.status === "cap0";
                const rowClass = row.readFailed
                  ? "text-zinc-500"
                  : rowMuted
                    ? "text-zinc-500"
                    : "text-zinc-200";

                return (
                  <tr
                    key={row.marketId}
                    className={`border-b border-zinc-800/60 last:border-0 ${rowMuted ? "opacity-70" : ""}`}
                  >
                    <td className={`py-3.5 pr-4 ${rowClass}`}>
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-xs text-zinc-300">
                          {row.collateralSymbol}
                        </span>
                        <span className="font-medium text-zinc-100">{row.label}</span>
                      </div>
                    </td>
                    <td className={`py-3.5 pr-4 ${rowClass}`}>
                      <div className="flex items-center gap-2">
                        <StatusDot
                          status={row.oracleStatus === "red" ? "amber" : row.oracleStatus}
                          label={
                            row.oracleStatus === "amber" || row.oracleStatus === "red"
                              ? "Oracle unreachable"
                              : undefined
                          }
                        />
                        <span className="text-xs text-zinc-400">{row.oracleLabel}</span>
                      </div>
                    </td>
                    <td
                      className={`py-3.5 pr-4 text-right font-mono tabular-nums ${rowClass}`}
                      title={
                        row.allocated !== undefined
                          ? formatUsd(row.allocated, assetDecimals)
                          : undefined
                      }
                    >
                      {row.readFailed || row.allocated === undefined
                        ? "—"
                        : formatUsdCompact(row.allocated, assetDecimals)}
                    </td>
                    <td
                      className={`py-3.5 pr-4 text-right font-mono tabular-nums ${rowClass}`}
                      title={capTooltip(
                        row.absoluteCap,
                        row.relativeCap,
                        row.bindingCapValue,
                        assetDecimals,
                      )}
                    >
                      {row.readFailed || row.absoluteCap === undefined
                        ? "—"
                        : formatUsdCompact(row.absoluteCap, assetDecimals)}
                    </td>
                    <td className={`py-3.5 pr-4 text-right ${rowClass}`}>
                      <UtilizationBar
                        pct={row.capUtilizationPct}
                        readFailed={row.readFailed}
                      />
                    </td>
                    <td className="py-3.5 text-center">
                      <StatusBadge status={row.readFailed ? "error" : row.status} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {!isLoading && rows.length > 0 ? (
            <tfoot>
              <tr className="border-t border-zinc-700/80 text-zinc-400">
                <td className="py-3 pr-4 text-xs uppercase tracking-wide">Idle USDC</td>
                <td colSpan={2} />
                <td
                  className="py-3 pr-4 text-right font-mono tabular-nums"
                  title={idle !== undefined ? formatUsd(idle, assetDecimals) : undefined}
                >
                  {idle !== undefined ? formatUsdCompact(idle, assetDecimals) : "—"}
                </td>
                <td colSpan={2} className="py-3 text-right text-xs text-zinc-500">
                  {totalAllocated !== undefined && totalAssets !== undefined
                    ? `Σ allocated + idle = ${formatUsdCompact(totalAllocated + (idle ?? 0n), assetDecimals)}`
                    : null}
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </Card>
  );
}
