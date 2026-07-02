import { getDb } from "./db.js";

type EventRow = {
  from_addr: string;
  to_addr: string;
  shares: string;
  ts: string;
};

/** Rebuild balance_intervals from vault_events (simple replay). */
export async function rebuildIntervals(): Promise<void> {
  const db = getDb();
  const { data: events, error } = await db
    .from("vault_events")
    .select("from_addr, to_addr, shares, ts")
    .order("block", { ascending: true })
    .order("log_index", { ascending: true });
  if (error) throw error;

  const balances = new Map<string, bigint>();
  const openStart = new Map<string, string>();

  for (const ev of (events ?? []) as EventRow[]) {
    const ts = ev.ts;
    const amount = BigInt(ev.shares);

    if (ev.from_addr !== "0x0000000000000000000000000000000000000000") {
      await closeInterval(db, ev.from_addr, ts, balances, openStart);
      const prev = balances.get(ev.from_addr) ?? 0n;
      balances.set(ev.from_addr, prev - amount);
    }

    if (ev.to_addr !== "0x0000000000000000000000000000000000000000") {
      await closeInterval(db, ev.to_addr, ts, balances, openStart);
      const prev = balances.get(ev.to_addr) ?? 0n;
      balances.set(ev.to_addr, prev + amount);
      openStart.set(ev.to_addr, ts);
      await ensureUser(db, ev.to_addr);
    }
  }
}

async function ensureUser(db: ReturnType<typeof getDb>, wallet: string) {
  const code = wallet.slice(2, 8).toUpperCase();
  await db.from("users").upsert(
    { wallet, referral_code: code },
    { onConflict: "wallet", ignoreDuplicates: true }
  );
}

async function closeInterval(
  db: ReturnType<typeof getDb>,
  wallet: string,
  endTs: string,
  balances: Map<string, bigint>,
  openStart: Map<string, string>
) {
  const start = openStart.get(wallet);
  if (!start) return;
  const shares = balances.get(wallet) ?? 0n;
  await db.from("balance_intervals").upsert(
    {
      wallet,
      shares: shares.toString(),
      start_ts: start,
      end_ts: endTs,
    },
    { onConflict: "wallet,start_ts" }
  );
  openStart.delete(wallet);
}
