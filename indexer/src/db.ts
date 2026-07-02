import "dotenv/config";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function getDb(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required");
    client = createClient(url, key);
  }
  return client;
}

export type IndexerState = {
  last_block: bigint;
  last_block_hash: string | null;
  last_accrual_at: string | null;
  backfill_completed: boolean;
  asset_decimals: number | null;
  vault_address: string | null;
};

export async function getIndexerState(): Promise<IndexerState> {
  const { data, error } = await getDb().from("indexer_state").select("*").eq("id", 1).single();
  if (error) throw error;
  return {
    last_block: BigInt(data.last_block),
    last_block_hash: data.last_block_hash ?? null,
    last_accrual_at: data.last_accrual_at ?? null,
    backfill_completed: Boolean(data.backfill_completed),
    asset_decimals: data.asset_decimals != null ? Number(data.asset_decimals) : null,
    vault_address: data.vault_address ?? null,
  };
}

export async function setIndexerCursor(block: bigint, blockHash: string): Promise<void> {
  const { error } = await getDb()
    .from("indexer_state")
    .update({
      last_block: block.toString(),
      last_block_hash: blockHash,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw error;
}

export async function setBackfillCompleted(): Promise<void> {
  const { error } = await getDb()
    .from("indexer_state")
    .update({ backfill_completed: true, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) throw error;
}

export async function setAssetDecimals(decimals: number, vault: string): Promise<void> {
  const { error } = await getDb()
    .from("indexer_state")
    .update({
      asset_decimals: decimals,
      vault_address: vault.toLowerCase(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw error;
}

export async function setLastAccrualAt(iso: string): Promise<void> {
  const { error } = await getDb()
    .from("indexer_state")
    .update({ last_accrual_at: iso, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) throw error;
}

export async function deleteEventsFromBlock(block: bigint): Promise<void> {
  const { error } = await getDb().from("deposit_events").delete().gte("block", Number(block));
  if (error) throw error;
}

export type DepositEventInsert = {
  wallet: string;
  vault: string;
  event_type: "deposit" | "withdraw";
  assets: string;
  shares: string;
  block: number;
  block_hash: string;
  tx_hash: string;
  log_index: number;
  ts: string;
};

export async function insertDepositEvents(rows: DepositEventInsert[]): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await getDb().from("deposit_events").upsert(rows, {
    onConflict: "tx_hash,log_index",
    ignoreDuplicates: true,
  });
  if (error) throw error;
}

/** @deprecated v1 table — kept for migration period */
export type VaultEventRow = {
  block: number;
  tx_hash: string;
  log_index: number;
  from_addr: string;
  to_addr: string;
  shares: string;
  ts: string;
};

export async function insertVaultEvents(rows: VaultEventRow[]): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await getDb().from("vault_events").upsert(rows, {
    onConflict: "tx_hash,log_index",
    ignoreDuplicates: true,
  });
  if (error) throw error;
}
