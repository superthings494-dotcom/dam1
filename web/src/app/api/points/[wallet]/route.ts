import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";

const DISCLAIMER =
  "Points are a non-monetary loyalty metric. No claim on assets. Withdraw anytime — funds are never locked; only your earning multiplier resets.";

export async function GET(_: Request, { params }: { params: { wallet: string } }) {
  const wallet = params.wallet.toLowerCase();
  const db = getServiceSupabase();
  if (!db) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const vault = process.env.NEXT_PUBLIC_VAULT_ADDRESS?.toLowerCase();

  const { data: balance, error: balErr } = await db
    .from("points_balances")
    .select("total_vested, total_unvested")
    .eq("wallet", wallet)
    .maybeSingle();

  if (balErr) return NextResponse.json({ error: balErr.message }, { status: 500 });

  let position: {
    current_multiplier: number;
    effective_age_days: number;
    current_assets: string;
  } | null = null;

  if (vault) {
    const { data: pos } = await db
      .from("positions")
      .select("current_multiplier, effective_age_days, current_assets")
      .eq("wallet", wallet)
      .eq("vault", vault)
      .maybeSingle();
    position = pos;
  }

  return NextResponse.json({
    wallet,
    total_vested: Number(balance?.total_vested ?? 0),
    total_unvested: Number(balance?.total_unvested ?? 0),
    current_multiplier: Number(position?.current_multiplier ?? 1),
    effective_age_days: Number(position?.effective_age_days ?? 0),
    current_assets: position?.current_assets ?? null,
    disclaimer: DISCLAIMER,
  });
}
