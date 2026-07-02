import { LOG_PAGE_SIZE } from "./pointsConfig.js";
import {
  createClientFromEnv,
  fetchAssetDecimals,
  fetchDepositWithdrawLogs,
  getBackfillFromBlock,
  getFinalizedHead,
  getVaultAddress,
} from "./chain.js";
import {
  deleteEventsFromBlock,
  getDb,
  getIndexerState,
  insertDepositEvents,
  setAssetDecimals,
  setBackfillCompleted,
  setIndexerCursor,
} from "./db.js";
import { applyDeposit, applyWithdraw, rebuildAllTranches } from "./tranches.js";

/**
 * One-time historical replay for existing vault holders.
 * @see indexer/docs/POINTS_BACKFILL.md
 */
export async function runBackfill(): Promise<void> {
  const client = createClientFromEnv();
  const vault = getVaultAddress();
  const state = await getIndexerState();

  if (state.backfill_completed) {
    console.log("Backfill already completed — skipping");
    return;
  }

  const decimals = await fetchAssetDecimals(client, vault);
  await setAssetDecimals(decimals, vault);
  console.log(`asset decimals() = ${decimals} (on-chain read)`);

  const fromBlock = getBackfillFromBlock();
  const toBlock = await getFinalizedHead(client);
  console.log(`Backfilling Deposit/Withdraw ${fromBlock} → ${toBlock}`);

  let cursor = fromBlock;
  let total = 0;

  while (cursor <= toBlock) {
    const end = cursor + LOG_PAGE_SIZE - 1n > toBlock ? toBlock : cursor + LOG_PAGE_SIZE - 1n;
    const events = await fetchDepositWithdrawLogs(client, vault, cursor, end);

    const rows = events.map((ev) => ({
      wallet: ev.wallet,
      vault: vault.toLowerCase(),
      event_type: ev.event_type,
      assets: ev.assets.toString(),
      shares: ev.shares.toString(),
      block: Number(ev.block),
      block_hash: ev.blockHash,
      tx_hash: ev.txHash,
      log_index: ev.logIndex,
      ts: ev.ts.toISOString(),
    }));

    await insertDepositEvents(rows);
    total += rows.length;
    cursor = end + 1n;
    console.log(`  indexed through block ${end} (${total} events)`);
  }

  await rebuildAllTranches(getDb(), vault);
  const headBlock = await client.getBlock({ blockNumber: toBlock });
  await setIndexerCursor(toBlock, headBlock.hash ?? "0x");
  await setBackfillCompleted();
  console.log(`Backfill complete — ${total} events, tranches rebuilt`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runBackfill().catch(console.error);
}
