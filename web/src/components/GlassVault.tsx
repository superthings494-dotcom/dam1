"use client";

import { useReadContract } from "wagmi";
import { VAULT_ADDRESS } from "@/config/contracts";
import { vaultV2Abi } from "@/abis/vaultV2";
import { USDC_DECIMALS } from "@/config/markets";
import { formatToken } from "@/lib/format";

/** Compact vault TVL snippet for /vault page. */
export function GlassVault() {
  const { data: totalAssets } = useReadContract({
    address: VAULT_ADDRESS,
    abi: vaultV2Abi,
    functionName: "totalAssets",
    query: { enabled: Boolean(VAULT_ADDRESS) },
  });

  if (!VAULT_ADDRESS) {
    return <p className="text-sm text-zinc-500">Set NEXT_PUBLIC_VAULT_ADDRESS after deployment.</p>;
  }

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-6">
      <p className="text-xs uppercase tracking-wide text-zinc-500">Vault TVL (on-chain)</p>
      <p className="mt-1 text-2xl font-semibold text-zinc-100">
        {totalAssets !== undefined
          ? formatToken(totalAssets, USDC_DECIMALS, "USDC")
          : "—"}
      </p>
      <a href="/" className="mt-3 inline-block text-sm text-emerald-500 hover:text-emerald-400">
        Full Glass dashboard →
      </a>
    </div>
  );
}
