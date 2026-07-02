import { base } from "viem/chains";

/**
 * Base mainnet (chainId 8453). RPC URL comes from env — prefer Alchemy/Infura over public endpoints.
 */
export const BASE_CHAIN_ID = 8453 as const;

export const baseRpcUrl =
  process.env.NEXT_PUBLIC_BASE_RPC_URL ?? "https://mainnet.base.org";

/** Wagmi/viem chain definition for Base mainnet. */
export const baseChain = {
  ...base,
  rpcUrls: {
    ...base.rpcUrls,
    default: { http: [baseRpcUrl] },
    public: { http: [baseRpcUrl] },
  },
} as const;

export const SUPPORTED_CHAINS = [baseChain] as const;

export const DEFAULT_CHAIN = baseChain;
