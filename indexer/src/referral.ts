import { getDb } from "./db.js";

export async function bindReferral(
  wallet: string,
  referralCode: string,
  referredByWallet: string
): Promise<void> {
  const db = getDb();
  const { data: inviter, error } = await db
    .from("users")
    .select("wallet")
    .eq("referral_code", referralCode)
    .maybeSingle();
  if (error) throw error;
  if (!inviter || inviter.wallet.toLowerCase() !== referredByWallet.toLowerCase()) {
    throw new Error("Invalid referral code");
  }
  if (inviter.wallet.toLowerCase() === wallet.toLowerCase()) {
    throw new Error("Self-referral not allowed");
  }

  const ownCode = wallet.slice(2, 8).toUpperCase();
  await db.from("users").upsert({
    wallet: wallet.toLowerCase(),
    referral_code: ownCode,
    referred_by: inviter.wallet,
  });
}

export function generateReferralCode(wallet: string): string {
  return wallet.slice(2, 8).toUpperCase();
}
