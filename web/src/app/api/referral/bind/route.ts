import { NextRequest, NextResponse } from "next/server";
import { verifyMessage } from "viem";
import { getServiceSupabase } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { wallet, referralCode, signature, message } = body as {
    wallet?: string;
    referralCode?: string;
    signature?: `0x${string}`;
    message?: string;
  };

  if (!wallet || !referralCode || !signature || !message) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const valid = await verifyMessage({
    address: wallet as `0x${string}`,
    message,
    signature,
  });
  if (!valid) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  const db = getServiceSupabase();
  if (!db) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const { data: inviter } = await db
    .from("users")
    .select("wallet")
    .eq("referral_code", referralCode)
    .maybeSingle();
  if (!inviter) return NextResponse.json({ error: "Invalid referral code" }, { status: 404 });

  const ownCode = wallet.slice(2, 8).toUpperCase();
  const { error } = await db.from("users").upsert({
    wallet: wallet.toLowerCase(),
    referral_code: ownCode,
    referred_by: inviter.wallet,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
