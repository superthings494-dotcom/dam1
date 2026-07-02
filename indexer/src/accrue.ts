import { ACCRUAL_INTERVAL_SEC } from "./pointsConfig.js";
import { getDb, getIndexerState, setLastAccrualAt } from "./db.js";
import { accrueWallet, getAssetDecimals, loadPointConfig } from "./tranches.js";

/** Hourly accrual tick — sign-off #1 */
export async function runAccrual(): Promise<void> {
  const db = getDb();
  const cfg = await loadPointConfig(db);
  const decimals = await getAssetDecimals(db);
  const state = await getIndexerState();
  const vault = state.vault_address;
  if (!vault) throw new Error("vault_address not set in indexer_state");

  const now = new Date();
  const periodEnd = now;
  const lastAccrual = state.last_accrual_at ? new Date(state.last_accrual_at) : new Date(now.getTime() - ACCRUAL_INTERVAL_SEC * 1000);
  const periodStart = lastAccrual;

  const elapsedSec = (periodEnd.getTime() - periodStart.getTime()) / 1000;
  if (elapsedSec < ACCRUAL_INTERVAL_SEC * 0.9) {
    console.log(`Accrual skipped — only ${elapsedSec}s since last tick`);
    return;
  }

  const { data: positions, error } = await db
    .from("positions")
    .select("wallet")
    .eq("vault", vault)
    .gt("current_assets", 0);
  if (error) throw error;

  let count = 0;
  for (const row of positions ?? []) {
    await accrueWallet(db, cfg, row.wallet, vault, decimals, periodStart, periodEnd);
    count++;
  }

  await setLastAccrualAt(periodEnd.toISOString());
  console.log(`Accrued hourly points for ${count} wallets`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runAccrual().catch(console.error);
}
