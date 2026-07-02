"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";

import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";

const DISCLAIMER =
  "Points are a non-monetary loyalty metric. No claim on assets. Withdraw anytime — funds are never locked; only your earning multiplier resets.";

type RewardsResponse = {
  wallet: string;
  total_vested: number;
  total_unvested: number;
  current_multiplier: number;
  effective_age_days: number;
  current_assets: string | null;
  disclaimer: string;
};

function formatMultiplier(m: number): string {
  return `${m.toFixed(2)}×`;
}

export function RewardsPanel() {
  const { address, isConnected } = useAccount();
  const [data, setData] = useState<RewardsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!address) {
      setData(null);
      return;
    }
    setLoading(true);
    fetch(`/api/points/${address}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [address]);

  const vestingPct =
    data && data.total_vested + data.total_unvested > 0
      ? (data.total_vested / (data.total_vested + data.total_unvested)) * 100
      : 0;

  return (
    <Card title="Rewards (off-chain loyalty)">
      <p className="mb-1 text-xs uppercase tracking-wide text-amber-500/90">
        Not on-chain · separate from vault TVL above
      </p>
      <p className="mb-5 border-l-2 border-zinc-700 pl-3 text-xs leading-relaxed text-zinc-500">
        {DISCLAIMER}
      </p>
      <p className="mb-5 text-xs text-zinc-500">
        Unvested points are never credited to your wallet — not a fee or clawback. Withdrawing
        reduces future earning rate on remaining deposits only.
      </p>

      {!isConnected ? (
        <p className="text-sm text-zinc-500">Connect wallet to view your loyalty points.</p>
      ) : loading ? (
        <div className="animate-pulse space-y-3">
          <div className="h-8 w-40 rounded bg-zinc-800/80" />
          <div className="h-4 w-full rounded bg-zinc-800/60" />
        </div>
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Vested points"
              value={data?.total_vested?.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? "0"}
              hint="Spendable loyalty balance"
            />
            <Stat
              label="Unvested (vesting)"
              value={data?.total_unvested?.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? "0"}
              hint="First 30 days · linear vest"
            />
            <Stat
              label="Current multiplier"
              value={data ? formatMultiplier(data.current_multiplier) : "1.00×"}
              hint="FIFO tranche tiers"
            />
            <Stat
              label="Effective deposit age"
              value={data ? `${Math.floor(data.effective_age_days)} days` : "—"}
              hint="Weighted avg of remaining tranches"
            />
          </div>

          {data && data.total_unvested > 0 ? (
            <div className="mt-6">
              <div className="mb-1 flex justify-between text-xs text-zinc-500">
                <span>Vesting progress</span>
                <span>{vestingPct.toFixed(0)}% vested</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500/80 transition-all"
                  style={{ width: `${Math.min(100, vestingPct)}%` }}
                />
              </div>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}
