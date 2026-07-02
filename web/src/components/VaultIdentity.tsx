"use client";

import { useReadContracts } from "wagmi";

import { vaultV2Abi } from "@/abis/vaultV2";
import { isConfigured, VAULT_ADDRESS } from "@/config/contracts";

/**
 * Foundation smoke test: read vault name + symbol from Base mainnet.
 * No wallet connection required.
 */
export function VaultIdentity() {
  const enabled = isConfigured();

  const { data, isLoading, isError, error } = useReadContracts({
    contracts: [
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "name" },
      { address: VAULT_ADDRESS, abi: vaultV2Abi, functionName: "symbol" },
    ],
    query: { enabled },
  });

  if (!enabled) {
    return (
      <p className="text-sm text-amber-200">
        Set NEXT_PUBLIC_VAULT_ADDRESS in .env.local to enable on-chain reads.
      </p>
    );
  }

  if (isLoading) {
    return <p className="text-sm text-zinc-400">Loading vault metadata from Base mainnet…</p>;
  }

  if (isError) {
    return (
      <p className="text-sm text-red-400">
        Failed to read vault: {error?.message ?? "RPC error"}
      </p>
    );
  }

  const name = data?.[0]?.result as string | undefined;
  const symbol = data?.[1]?.result as string | undefined;

  return (
    <div className="space-y-2">
      <p className="text-2xl font-semibold text-zinc-50">
        {name ?? "—"} <span className="text-zinc-400">({symbol ?? "—"})</span>
      </p>
      <p className="font-mono text-xs text-emerald-400">
        On-chain read OK · {VAULT_ADDRESS}
      </p>
    </div>
  );
}
