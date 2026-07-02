import type { Address } from "viem";

/**
 * Single source of truth for on-chain contract addresses.
 *
 * After DAM deploys its own vault, change VAULT_ADDRESS here (via NEXT_PUBLIC_VAULT_ADDRESS
 * in .env.local) — no other file should hardcode the vault address.
 */
export const VAULT_ADDRESS = (process.env.NEXT_PUBLIC_VAULT_ADDRESS ?? "") as Address;

/** Morpho Blue singleton on Base (chainId 8453). Verified in contracts/script/config/DamVaultConfig.sol. */
export const MORPHO = "0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb" as Address;

/** MorphoMarketV1AdapterV2Factory on Base. DamVaultConfig.sol ADAPTER_V2_FACTORY. */
export const ADAPTER_V2_FACTORY = "0x9a1B378C43BA535cDB89934230F0D3890c51C0EB" as Address;

export function isConfigured(): boolean {
  return VAULT_ADDRESS.length > 0 && VAULT_ADDRESS !== "0x";
}
