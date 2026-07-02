"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";

type PointsResponse = {
  wallet: string;
  epoch: number;
  total_points: number;
  referral_multiplier: number;
};

export function PointsCard() {
  const { address } = useAccount();
  const [data, setData] = useState<PointsResponse | null>(null);

  useEffect(() => {
    if (!address) return;
    fetch(`/api/points/${address}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => setData(null));
  }, [address]);

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-6">
      <h3 className="text-lg font-medium text-zinc-100">Loyalty points</h3>
      <p className="mt-2 text-3xl font-semibold text-emerald-400">
        {data?.total_points?.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? "—"}
      </p>
      <p className="mt-1 text-xs text-zinc-500">Off-chain, non-transferable. Epoch {data?.epoch ?? "—"}</p>
    </div>
  );
}
