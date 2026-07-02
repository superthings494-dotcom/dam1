"use client";

import { useVaultOverview } from "@/hooks/useVaultOverview";
import { formatUsd } from "@/lib/format";
import { VAULT_ADDRESS } from "@/config/contracts";
import { StatusDot } from "@/components/ui/StatusDot";

export function VaultHeader() {
  const {
    name,
    symbol,
    assetSymbol,
    assetDecimals,
    totalAssets,
    isLoading,
    isError,
    isLive,
  } = useVaultOverview();

  const tvl =
    totalAssets !== undefined && assetDecimals !== undefined
      ? formatUsd(totalAssets, assetDecimals)
      : "—";

  return (
    <header className="space-y-6 border-b border-zinc-800/80 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-emerald-500">Glass Vault</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-50">
            {isLoading ? "Loading…" : name ?? "—"}
            {!isLoading && symbol ? (
              <span className="ml-2 text-xl font-normal text-zinc-400">({symbol})</span>
            ) : null}
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Underlying asset:{" "}
            <span className="font-medium text-zinc-200">
              {isLoading ? "…" : assetSymbol ?? "—"}
            </span>
            <span className="text-zinc-600"> · </span>
            Morpho Vault V2 on Base
          </p>
        </div>
        <StatusDot
          status={isLive ? "green" : isError ? "red" : isLoading ? "unknown" : "amber"}
          label={isLive ? "Live on-chain" : isError ? "Read error" : isLoading ? "Syncing…" : "Pending"}
        />
      </div>

      <div>
        <p className="text-xs uppercase tracking-wide text-zinc-500">Total Value Locked</p>
        <p className="mt-1 text-4xl font-semibold tabular-nums tracking-tight text-zinc-50">
          {isLoading ? "—" : tvl}
        </p>
        <p className="mt-2 font-mono text-xs text-zinc-600">
          vault.totalAssets() · {VAULT_ADDRESS}
        </p>
      </div>
    </header>
  );
}
