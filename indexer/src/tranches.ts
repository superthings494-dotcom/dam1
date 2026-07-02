import type { SupabaseClient } from "@supabase/supabase-js";

import {
  ACCRUAL_INTERVAL_SEC,
  assetsToHuman,
  multiplierForAgeDays,
  VESTING_DAYS,
  vestingFraction,
  type PointConfig,
} from "./pointsConfig.js";

export type TrancheRow = {
  tranche_id: number;
  wallet: string;
  vault: string;
  amount_remaining: string;
  deposited_ts: string;
  sequence: number;
  is_active: boolean;
  accrual_gross_pre30: number;
  vested_from_pre30: number;
};

export type DepositEventRow = {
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

export async function ensureWallet(db: SupabaseClient, wallet: string): Promise<void> {
  await db.from("wallets").upsert({ wallet: wallet.toLowerCase() }, { onConflict: "wallet" });
}

/** Weighted average tranche age in days */
export function effectiveAgeDays(tranches: TrancheRow[], nowMs: number): number {
  let total = 0n;
  let weightedSec = 0;
  for (const t of tranches) {
    if (!t.is_active) continue;
    const amt = BigInt(t.amount_remaining);
    if (amt === 0n) continue;
    total += amt;
    const ageSec = Math.max(0, (nowMs - new Date(t.deposited_ts).getTime()) / 1000);
    weightedSec += Number(amt) * ageSec;
  }
  if (total === 0n) return 0;
  return weightedSec / Number(total) / 86400;
}

/** Blended multiplier from tranche-weighted tiers */
export function blendedMultiplier(tranches: TrancheRow[], nowMs: number): number {
  let total = 0n;
  let weighted = 0;
  for (const t of tranches) {
    if (!t.is_active) continue;
    const amt = BigInt(t.amount_remaining);
    if (amt === 0n) continue;
    total += amt;
    const ageDays = Math.max(0, (nowMs - new Date(t.deposited_ts).getTime()) / 86400000);
    weighted += Number(amt) * multiplierForAgeDays(ageDays);
  }
  if (total === 0n) return 1;
  return weighted / Number(total);
}

export async function loadActiveTranches(
  db: SupabaseClient,
  wallet: string,
  vault: string,
): Promise<TrancheRow[]> {
  const { data, error } = await db
    .from("deposit_tranches")
    .select("*")
    .eq("wallet", wallet.toLowerCase())
    .eq("vault", vault.toLowerCase())
    .eq("is_active", true)
    .order("deposited_ts", { ascending: true })
    .order("sequence", { ascending: true });
  if (error) throw error;
  return (data ?? []) as TrancheRow[];
}

/** Merge same-block deposits into one tranche */
export async function applyDeposit(
  db: SupabaseClient,
  wallet: string,
  vault: string,
  assets: bigint,
  shares: bigint,
  ts: string,
  block: number,
): Promise<void> {
  const w = wallet.toLowerCase();
  const v = vault.toLowerCase();
  await ensureWallet(db, w);

  const { data: existing } = await db
    .from("deposit_tranches")
    .select("*")
    .eq("wallet", w)
    .eq("vault", v)
    .eq("is_active", true)
    .eq("deposited_ts", ts)
    .maybeSingle();

  if (existing) {
    const newAmt = BigInt(existing.amount_remaining) + assets;
    const { error } = await db
      .from("deposit_tranches")
      .update({ amount_remaining: newAmt.toString() })
      .eq("tranche_id", existing.tranche_id);
    if (error) throw error;
  } else {
    const { error } = await db.from("deposit_tranches").insert({
      wallet: w,
      vault: v,
      amount_remaining: assets.toString(),
      deposited_ts: ts,
      sequence: block,
      is_active: true,
    });
    if (error) throw error;
  }

  await refreshPosition(db, w, v, shares, "add");
}

/** FIFO withdraw — forfeit unvested on consumed slices only */
export async function applyWithdraw(
  db: SupabaseClient,
  wallet: string,
  vault: string,
  assets: bigint,
  shares: bigint,
  ts: string,
): Promise<number> {
  const w = wallet.toLowerCase();
  const v = vault.toLowerCase();
  let remaining = assets;
  let totalForfeited = 0;

  const tranches = await loadActiveTranches(db, w, v);

  for (const tranche of tranches) {
    if (remaining === 0n) break;
    const trancheAmt = BigInt(tranche.amount_remaining);
    if (trancheAmt === 0n) continue;

    const take = remaining < trancheAmt ? remaining : trancheAmt;
    const unvested = Math.max(0, tranche.accrual_gross_pre30 - tranche.vested_from_pre30);
    const forfeit =
      trancheAmt > 0n
        ? (unvested * Number(take)) / Number(trancheAmt)
        : 0;
    totalForfeited += forfeit;

    const left = trancheAmt - take;
    if (left === 0n) {
      await db
        .from("deposit_tranches")
        .update({ amount_remaining: "0", is_active: false })
        .eq("tranche_id", tranche.tranche_id);
    } else {
      const newGross = tranche.accrual_gross_pre30 * (Number(left) / Number(trancheAmt));
      const newVested = tranche.vested_from_pre30 * (Number(left) / Number(trancheAmt));
      await db
        .from("deposit_tranches")
        .update({
          amount_remaining: left.toString(),
          accrual_gross_pre30: newGross,
          vested_from_pre30: newVested,
        })
        .eq("tranche_id", tranche.tranche_id);
    }
    remaining -= take;
  }

  if (totalForfeited > 0) {
    await appendLedgerForfeit(db, w, v, ts, totalForfeited);
    await adjustBalanceUnvested(db, w, -totalForfeited);
  }

  await refreshPosition(db, w, v, shares, "sub");
  return totalForfeited;
}

async function appendLedgerForfeit(
  db: SupabaseClient,
  wallet: string,
  vault: string,
  ts: string,
  forfeited: number,
): Promise<void> {
  await db.from("points_ledger").insert({
    wallet,
    vault,
    period_start: ts,
    period_end: ts,
    avg_deposited: 0,
    multiplier_applied: 0,
    points_earned: 0,
    points_vested: 0,
    points_unvested: 0,
    points_forfeited: forfeited,
  });
}

async function refreshPosition(
  db: SupabaseClient,
  wallet: string,
  vault: string,
  _shareDelta: bigint,
  _mode: "add" | "sub",
): Promise<void> {
  const tranches = await loadActiveTranches(db, wallet, vault);
  const nowMs = Date.now();
  let currentAssets = 0n;
  for (const t of tranches) {
    currentAssets += BigInt(t.amount_remaining);
  }
  const ageDays = effectiveAgeDays(tranches, nowMs);
  const mult = blendedMultiplier(tranches, nowMs);

  await db.from("positions").upsert({
    wallet,
    vault,
    current_assets: currentAssets.toString(),
    effective_age_days: ageDays,
    current_multiplier: mult,
    updated_at: new Date().toISOString(),
  });
}

export async function replayWalletFromEvents(
  db: SupabaseClient,
  wallet: string,
  vault: string,
): Promise<void> {
  await db.from("deposit_tranches").delete().eq("wallet", wallet).eq("vault", vault);

  const { data: events, error } = await db
    .from("deposit_events")
    .select("*")
    .eq("wallet", wallet)
    .eq("vault", vault)
    .order("block", { ascending: true })
    .order("log_index", { ascending: true });
  if (error) throw error;

  for (const ev of events ?? []) {
    const assets = BigInt(ev.assets);
    const shares = BigInt(ev.shares);
    if (ev.event_type === "deposit") {
      await applyDeposit(db, wallet, vault, assets, shares, ev.ts, ev.block);
    } else {
      await applyWithdraw(db, wallet, vault, assets, shares, ev.ts);
    }
  }
}

export async function rebuildAllTranches(db: SupabaseClient, vault: string): Promise<void> {
  const { data: wallets, error } = await db
    .from("deposit_events")
    .select("wallet")
    .eq("vault", vault.toLowerCase());
  if (error) throw error;
  const unique = [...new Set((wallets ?? []).map((r) => r.wallet as string))];
  for (const w of unique) {
    await replayWalletFromEvents(db, w, vault);
  }
}

/** Hourly accrual for one wallet */
export async function accrueWallet(
  db: SupabaseClient,
  cfg: PointConfig,
  wallet: string,
  vault: string,
  assetDecimals: number,
  periodStart: Date,
  periodEnd: Date,
): Promise<void> {
  const tranches = await loadActiveTranches(db, wallet, vault);
  if (tranches.length === 0) return;

  const midMs = (periodStart.getTime() + periodEnd.getTime()) / 2;
  let totalVested = 0;
  let totalUnvested = 0;
  let avgDeposited = 0;
  let multSum = 0;
  let trancheCount = 0;

  for (const tranche of tranches) {
    const amt = BigInt(tranche.amount_remaining);
    if (amt === 0n) continue;

    const ageDays = Math.max(0, (midMs - new Date(tranche.deposited_ts).getTime()) / 86400000);
    const mult = multiplierForAgeDays(ageDays);
    const humanAssets = assetsToHuman(amt, assetDecimals);
    const hours = ACCRUAL_INTERVAL_SEC / 3600;
    const gross = cfg.base_rate * humanAssets * mult * hours;

    let newlyVested = 0;
    let stillUnvested = 0;

    if (ageDays >= VESTING_DAYS) {
      newlyVested = gross;
    } else {
      const newGross = tranche.accrual_gross_pre30 + gross;
      const targetVested = newGross * vestingFraction(ageDays);
      newlyVested = Math.max(0, targetVested - tranche.vested_from_pre30);
      stillUnvested = gross - newlyVested;

      await db
        .from("deposit_tranches")
        .update({
          accrual_gross_pre30: newGross,
          vested_from_pre30: tranche.vested_from_pre30 + newlyVested,
        })
        .eq("tranche_id", tranche.tranche_id);
    }

    totalVested += newlyVested;
    totalUnvested += stillUnvested;
    avgDeposited += humanAssets;
    multSum += mult;
    trancheCount++;

    await db.from("points_ledger").insert({
      wallet,
      vault,
      period_start: periodStart.toISOString(),
      period_end: periodEnd.toISOString(),
      avg_deposited: humanAssets,
      multiplier_applied: mult,
      points_earned: gross,
      points_vested: newlyVested,
      points_unvested: stillUnvested,
      tranche_id: tranche.tranche_id,
    });
  }

  if (trancheCount > 0) {
    await adjustBalance(db, wallet, totalVested, totalUnvested);
    await refreshPosition(db, wallet, vault, 0n, "add");
  }
}

async function adjustBalance(
  db: SupabaseClient,
  wallet: string,
  vestedDelta: number,
  unvestedDelta: number,
): Promise<void> {
  const { data } = await db.from("points_balances").select("*").eq("wallet", wallet).maybeSingle();
  const vested = (data?.total_vested ?? 0) + vestedDelta;
  const unvested = Math.max(0, (data?.total_unvested ?? 0) + unvestedDelta);
  await db.from("points_balances").upsert({
    wallet,
    total_vested: vested,
    total_unvested: unvested,
    updated_at: new Date().toISOString(),
  });
}

async function adjustBalanceUnvested(db: SupabaseClient, wallet: string, delta: number): Promise<void> {
  const { data } = await db.from("points_balances").select("*").eq("wallet", wallet).maybeSingle();
  const unvested = Math.max(0, (data?.total_unvested ?? 0) + delta);
  await db.from("points_balances").upsert({
    wallet,
    total_vested: data?.total_vested ?? 0,
    total_unvested: unvested,
    updated_at: new Date().toISOString(),
  });
}

export async function loadPointConfig(db: SupabaseClient): Promise<PointConfig> {
  const { data, error } = await db.from("point_config").select("base_rate").eq("id", 1).single();
  if (error) throw error;
  return { base_rate: Number(data.base_rate) };
}

export async function getAssetDecimals(db: SupabaseClient): Promise<number> {
  const { data, error } = await db
    .from("indexer_state")
    .select("asset_decimals")
    .eq("id", 1)
    .single();
  if (error) throw error;
  if (data.asset_decimals == null) throw new Error("asset_decimals not set — run backfill or setAssetDecimals");
  return Number(data.asset_decimals);
}
