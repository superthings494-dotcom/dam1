"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Entry = { wallet_masked: string; total_points: number };

export default function PointsPage() {
  const [entries, setEntries] = useState<Entry[]>([]);

  useEffect(() => {
    fetch("/api/leaderboard")
      .then((r) => (r.ok ? r.json() : { entries: [] }))
      .then((d) => setEntries(d.entries ?? []))
      .catch(() => setEntries([]));
  }, []);

  return (
    <main className="mx-auto max-w-lg px-6 py-12">
      <Link href="/" className="text-sm text-emerald-500 hover:text-emerald-400">
        ← Glass Vault
      </Link>
      <h1 className="mt-4 text-2xl font-semibold text-zinc-100">Leaderboard</h1>
      <p className="mt-2 text-sm text-zinc-500">
        Ranked by vested loyalty points only. Non-monetary — no claim on vault assets.
      </p>
      <ul className="mt-8 space-y-3">
        {entries.map((e, i) => (
          <li
            key={e.wallet_masked}
            className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3"
          >
            <span className="text-zinc-400">
              #{i + 1} {e.wallet_masked}
            </span>
            <span className="text-emerald-400">
              {Number(e.total_points).toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
          </li>
        ))}
        {entries.length === 0 ? (
          <li className="text-center text-sm text-zinc-500">No entries yet.</li>
        ) : null}
      </ul>
    </main>
  );
}
