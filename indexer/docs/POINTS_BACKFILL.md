# Points indexer — initial backfill (existing holders)

When the indexer starts for the first time, wallets already deposited in the vault must **not**
get `deposited_ts = now` (that would reset streak age to zero).

## Policy: full historical replay (not first-observation)

On first run (`indexer_state.backfill_completed = false`):

1. Read `BACKFILL_FROM_BLOCK` (required on first deploy) — the block where the vault was deployed
   or the earliest block you want loyalty to count from. Verify on-chain / deploy broadcast JSON;
   do not guess from memory.
2. Page `Deposit` and `Withdraw` logs (IERC-4626) from `BACKFILL_FROM_BLOCK` through finalized
   head (`latest − REORG_DEPTH`).
3. Insert into `deposit_events` (idempotent on `tx_hash, log_index`).
4. Replay events in `(block, log_index)` order through the **FIFO tranche** engine — same code path
   as live `watch`.
5. Set `indexer_state.last_block` to finalized head and `backfill_completed = true`.

Existing holders then get tranche `deposited_ts` equal to their **actual first remaining deposit
event** after full replay (FIFO consumes withdrawn tranches correctly).

## Rejected: first-observation-only

Starting tranches at “first block we saw the wallet” without backscan would assign
`deposited_ts = indexer start time` → unfair age reset. Not used.

## Edge cases

| Case | Handling |
|------|----------|
| Wallet has on-chain balance but zero events in range | Log warning; optional manual tranche via ops script. Usually means `BACKFILL_FROM_BLOCK` is too late. |
| Reorg after backfill | Live watcher rolls back `deposit_events` at conflicting height and replays tranches from DB events. |
| Same-block deposit merge | Multiple deposits same `(wallet, block)` → single tranche (amount summed, earliest log index ts). |

## Env

```
BACKFILL_FROM_BLOCK=   # required once; vault deploy block on Base
REORG_DEPTH=30
START_BLOCK=             # alias for BACKFILL_FROM_BLOCK if unset
```

Run: `npm run backfill` then `npm run watch` on a schedule.
