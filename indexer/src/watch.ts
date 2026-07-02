import { LOG_PAGE_SIZE } from "./pointsConfig.js";
import {
  createClientFromEnv,
  fetchDepositWithdrawLogs,
  getFinalizedHead,
  getVaultAddress,
} from "./chain.js";
import {
  deleteEventsFromBlock,
  getIndexerState,
  getDb,
  insertDepositEvents,
  setIndexerCursor,
} from "./db.js";
import { applyDeposit, applyWithdraw } from "./tranches.js";

/** Incremental Deposit/Withdraw watcher after backfill */
export async function watchOnce(): Promise<void> {
  const client = createClientFromEnv();
  const vault = getVaultAddress();
  const state = await getIndexerState();

  if (!state.backfill_completed) {
    throw new Error("Run npm run backfill before watch");
  }

  const toBlock = await getFinalizedHead(client);
  if (toBlock <= state.last_block) {
    console.log("No new finalized blocks");
    return;
  }

  // Reorg guard: if parent hash mismatch at cursor, roll back and replay
  if (state.last_block_hash) {
    try {
      const cursorBlock = await client.getBlock({ blockNumber: state.last_block });
      if (cursorBlock.hash !== state.last_block_hash) {
        console.warn(`Reorg detected at ${state.last_block} — rolling back`);
        await deleteEventsFromBlock(state.last_block);
        const db = getDb();
        const { rebuildAllTranches } = await import("./tranches.js");
        await rebuildAllTranches(db, vault);
      }
    } catch {
      console.warn("Could not verify block hash — continuing");
    }
  }

  const fromBlock = state.last_block + 1n;
  const db = getDb();
  let total = 0;

  for (let cursor = fromBlock; cursor <= toBlock; cursor += LOG_PAGE_SIZE) {
    const end = cursor + LOG_PAGE_SIZE - 1n > toBlock ? toBlock : cursor + LOG_PAGE_SIZE - 1n;
    const events = await fetchDepositWithdrawLogs(client, vault, cursor, end);

    for (const ev of events) {
      const row = {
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
      };
      await insertDepositEvents([row]);

      if (ev.event_type === "deposit") {
        await applyDeposit(db, ev.wallet, vault, ev.assets, ev.shares, ev.ts.toISOString(), Number(ev.block));
      } else {
        await applyWithdraw(db, ev.wallet, vault, ev.assets, ev.shares, ev.ts.toISOString());
      }
      total++;
    }
  }

  const headBlock = await client.getBlock({ blockNumber: toBlock });
  await setIndexerCursor(toBlock, headBlock.hash ?? "0x");
  console.log(`Indexed ${total} events through block ${toBlock}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  watchOnce().catch(console.error);
}
